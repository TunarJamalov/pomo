/**
 * Pomo Plus / Pomo Pro subscriptions through Epoint.
 *
 * First payment: the website creates an `epoint_orders` row and sends the buyer
 * to Epoint ("register card and pay"). Epoint calls the website back; the website
 * checks the signature and queues the result in `billing_events`. This job works
 * through that queue, so payments made while the bot restarts are never lost.
 * A successful first payment opens an `epoint_subscriptions` row with the saved card.
 *
 * Renewals: when a period ends, this job charges the saved card (execute-pay).
 *   success           → next period, plan extended (until period end + grace)
 *   failed            → past_due, retried every 24h; after 3 failures the plan ends
 *   no answer         → wait for Epoint's callback before trying again, so a card is never charged twice
 *   cancelled by user → no charge; the plan ends when the paid period does
 *
 * Every order is applied at most once (epoint_orders.status), whichever of the
 * callback and the direct reply arrives first.
 *
 * 30-day pass (cycle 'pass'): a one-off payment without a saved card. It grants the
 * plan for 30 days and nothing renews; the expiry job tells the user when it ends.
 */
const { db, getPremiumEntitlement, extendPremiumUntil } = require('../utils/database');
const { revokeProAccess, isFullPro } = require('../utils/premiumManager');
const { t, getUserLanguage } = require('../utils/i18n');
const { PRO_STREAK_SHIELDS, PlanEmojis } = require('../utils/constants');
const epoint = require('../utils/epoint');

const PROVIDER = 'epoint';
const SOURCE = 'epoint';
const GRANTED_BY = 'EPOINT';
const GRACE_DAYS = 3;
const PASS_DAYS = 30;
const { PASS_REF } = epoint;
const MAX_ATTEMPTS = 3;
const HOUR_MS = 3600000;
const QUEUE_POLL_MS = 15 * 1000;
const RENEW_POLL_MS = 10 * 60 * 1000;

const toSql = date => date.toISOString().slice(0, 19).replace('T', ' ');
const fromSql = value => new Date(`${String(value).replace(' ', 'T')}Z`);

// Plans given by hand (beta testers, campaigns): neither bought through Epoint nor a trial (utils/proTrial.js)
const TRIAL_SOURCE = 'trial';
const isGift = ent => ent.source !== SOURCE && ent.source !== TRIAL_SOURCE;
const PLAN_RANK = { plus: 1, pro: 2, pro_beta: 2 };
const planRank = plan => PLAN_RANK[plan] || 0;

/** One month or one year later, keeping the day of month where it exists (31 Jan → 28/29 Feb). */
function addPeriod(date, cycle) {
    const d = new Date(date);
    const months = cycle === 'yearly' ? 12 : 1;
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
    return d;
}

function revokeIfOurs(userId, note) {
    const ent = getPremiumEntitlement(userId);
    // A paid pass is not the subscription's to take away
    if (ent?.status === 'active' && ent.source === SOURCE && !String(ent.provider_ref || '').startsWith(PASS_REF)) {
        revokeProAccess(userId, GRANTED_BY, note);
        return true;
    }
    return false;
}

function grantEntitlement({ userId, plan, until, providerRef, note }) {
    const wasFullPro = isFullPro(userId);
    extendPremiumUntil({ userId, until, grantedBy: GRANTED_BY, source: SOURCE, providerRef, note, planKey: plan });
    // Streak shields come with Pro only
    if (plan === 'pro' && !wasFullPro) {
        db.prepare('UPDATE users SET streak_shields_remaining = ?, pro_shields_month = ? WHERE discord_id = ?')
            .run(PRO_STREAK_SHIELDS, new Date().toISOString().slice(0, 7), userId);
    }
}

function grantPlan(userId, plan, periodEnd, subId) {
    grantEntitlement({
        userId,
        plan,
        until: new Date(periodEnd.getTime() + GRACE_DAYS * 86400000),
        providerRef: `epoint:${subId}`,
        note: `Epoint subscription #${subId}`,
    });
}

/**
 * A 30-day pass: paid once, no subscription, nothing renews. A pass bought while
 * another pass runs starts when that one ends, and a running Pro pass is never
 * turned into Plus (the website doesn't sell Plus then either).
 */
function applyPass(order, result, now) {
    return db.transaction(() => {
        const userId = order.discord_id;
        const ent = getPremiumEntitlement(userId);
        const running = ent?.status === 'active' && Boolean(ent.expires_at) && fromSql(ent.expires_at) > now;
        const gift = running && isGift(ent);

        // A user has one plan row: a Plus pass can't wait under a free Pro plan without taking
        // Pro away, so the payment is held for a refund (the website doesn't sell it then either)
        if (gift && planRank(ent.plan_key) > planRank(order.plan)) {
            db.prepare(`
                UPDATE epoint_orders SET status = 'review', transaction_id = ?, result = ?, updated_at = datetime('now')
                WHERE order_id = ?
            `).run(result.transaction || null, `paid; held: ${ent.plan_key} plan until ${ent.expires_at}`, order.order_id);
            return {
                result: `order ${order.order_id} paid during a ${ent.plan_key} plan until ${ent.expires_at}: held for a refund`,
                userId, change: 'held',
            };
        }

        // Another pass, or a free plan given by hand: the new 30 days start when it ends
        const stacking = running && (gift || String(ent.provider_ref || '').startsWith(PASS_REF));
        const start = stacking ? new Date(Math.max(now.getTime(), fromSql(ent.expires_at).getTime())) : now;
        const until = new Date(start.getTime() + PASS_DAYS * 86400000);
        const plan = stacking && ent.plan_key === 'pro' ? 'pro' : order.plan;

        db.prepare(`
            UPDATE epoint_orders SET status = 'success', transaction_id = ?, result = 'paid', updated_at = datetime('now')
            WHERE order_id = ?
        `).run(result.transaction || null, order.order_id);
        grantEntitlement({ userId, plan, until, providerRef: `${PASS_REF}${order.order_id}`, note: `Epoint 30-day pass ${order.order_id}` });
        return { result: `${plan} pass until ${until.toISOString()} (order ${order.order_id})`, userId, change: 'pass_activated', plan, until };
    })();
}

/**
 * Applies a payment result (from a callback or a direct execute-pay reply) to its order.
 * Returns { result, userId?, change?, plan? }; change drives DMs and logs in notify().
 */
function applyPaymentResult(result, now = new Date()) {
    const orderId = String(result?.order_id || '');
    const order = db.prepare('SELECT * FROM epoint_orders WHERE order_id = ?').get(orderId);
    if (!order) return { result: `unknown order ${orderId || '-'}` };
    const userId = order.discord_id;
    if (order.status === 'success') return { result: `order ${orderId} already applied`, userId };
    if (order.status === 'refunded') return { result: `order ${orderId} was refunded`, userId };

    if (result.status !== 'success') {
        db.prepare(`
            UPDATE epoint_orders SET status = 'failed', transaction_id = COALESCE(?, transaction_id), result = ?, updated_at = datetime('now')
            WHERE order_id = ? AND status != 'success'
        `).run(result.transaction || null, String(result.message || result.code || result.status || 'failed').slice(0, 200), orderId);
        return { result: `order ${orderId} ${result.status || 'failed'}`, userId };
    }

    // Never trust a payment for a different amount than we asked for
    if (result.amount != null && Math.abs(Number(result.amount) - Number(order.amount)) > 0.001) {
        db.prepare("UPDATE epoint_orders SET status = 'review', result = ?, updated_at = datetime('now') WHERE order_id = ?")
            .run(`amount ${result.amount} != ${order.amount}`, orderId);
        return { result: `order ${orderId} paid ${result.amount}, expected ${order.amount}: not applied`, userId, change: 'mismatch' };
    }

    if (order.cycle === 'pass') return applyPass(order, result, now);

    return db.transaction(() => {
        let subId = order.subscription_id;
        let periodEnd;
        if (order.kind === 'renewal') {
            const sub = db.prepare('SELECT * FROM epoint_subscriptions WHERE id = ?').get(subId);
            if (!sub) return { result: `renewal ${orderId} for missing subscription ${subId}`, userId };
            periodEnd = addPeriod(fromSql(sub.current_period_end), sub.cycle);
            db.prepare(`
                UPDATE epoint_subscriptions SET status = 'active', current_period_end = ?, failed_attempts = 0,
                    next_attempt_at = NULL, card_mask = COALESCE(?, card_mask), updated_at = datetime('now')
                WHERE id = ?
            `).run(toSql(periodEnd), result.card_mask || null, subId);
        } else {
            // A new subscription replaces any other the user still has (e.g. moving from Plus to Pro)
            db.prepare(`
                UPDATE epoint_subscriptions SET status = 'replaced', updated_at = datetime('now')
                WHERE discord_id = ? AND status IN ('active', 'past_due')
            `).run(userId);
            periodEnd = addPeriod(now, order.cycle);
            subId = db.prepare(`
                INSERT INTO epoint_subscriptions (discord_id, plan, cycle, amount, card_id, card_mask, status, current_period_end)
                VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
            `).run(userId, order.plan, order.cycle, order.amount, result.card_id || null, result.card_mask || null, toSql(periodEnd)).lastInsertRowid;
        }

        db.prepare(`
            UPDATE epoint_orders SET status = 'success', transaction_id = ?, subscription_id = ?, result = 'paid', updated_at = datetime('now')
            WHERE order_id = ?
        `).run(result.transaction || null, subId, orderId);

        grantPlan(userId, order.plan, periodEnd, subId);
        const change = order.kind === 'renewal' ? 'renewed' : 'activated';
        return { result: `${order.plan} until ${periodEnd.toISOString()} (order ${orderId})`, userId, change, plan: order.plan };
    })();
}

function endSubscription(sub, status, note) {
    db.prepare("UPDATE epoint_subscriptions SET status = ?, next_attempt_at = NULL, updated_at = datetime('now') WHERE id = ?")
        .run(status, sub.id);
    const revoked = revokeIfOurs(sub.discord_id, note);
    return { result: `subscription #${sub.id} ${status}${revoked ? ', plan removed' : ''}`, userId: sub.discord_id, change: revoked ? 'ended' : undefined };
}

async function renewOne(sub, now, charge) {
    if (sub.cancel_at_period_end) return endSubscription(sub, 'canceled', 'cancelled by the user');
    if (!sub.card_id) return endSubscription(sub, 'ended', 'no saved card to renew with');

    // A renewal that got no answer may still go through; give its callback a day before trying again
    const pending = db.prepare(`
        SELECT order_id, created_at FROM epoint_orders
        WHERE subscription_id = ? AND kind = 'renewal' AND status = 'new'
        ORDER BY created_at DESC LIMIT 1
    `).get(sub.id);
    if (pending) {
        if (now - fromSql(pending.created_at) < 24 * HOUR_MS) {
            db.prepare('UPDATE epoint_subscriptions SET next_attempt_at = ? WHERE id = ?').run(toSql(new Date(now.getTime() + HOUR_MS)), sub.id);
            return { result: `subscription #${sub.id} waiting for order ${pending.order_id}` };
        }
        db.prepare("UPDATE epoint_orders SET status = 'failed', result = 'no answer', updated_at = datetime('now') WHERE order_id = ?").run(pending.order_id);
    }

    const orderId = `pomo-r${sub.id}-${now.getTime()}`;
    db.prepare(`
        INSERT INTO epoint_orders (order_id, discord_id, plan, cycle, amount, kind, subscription_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'renewal', ?, ?, ?)
    `).run(orderId, sub.discord_id, sub.plan, sub.cycle, sub.amount, sub.id, toSql(now), toSql(now));

    let reply;
    try {
        reply = await charge({
            cardId: sub.card_id,
            orderId,
            amount: sub.amount,
            description: `Pomo ${sub.plan === 'pro' ? 'Pro' : 'Plus'} (${sub.cycle}) renewal`,
        });
    } catch (err) {
        db.prepare('UPDATE epoint_subscriptions SET next_attempt_at = ? WHERE id = ?').run(toSql(new Date(now.getTime() + HOUR_MS)), sub.id);
        return { result: `renewal ${orderId} got no answer: ${err.message}` };
    }

    const outcome = applyPaymentResult({ ...reply, order_id: orderId }, now);
    if (reply?.status === 'success') return outcome;

    const attempts = sub.failed_attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
        const ended = endSubscription(sub, 'ended', `renewal failed ${attempts} times`);
        return { ...ended, result: `${ended.result} after ${attempts} failed payments` };
    }
    db.prepare(`
        UPDATE epoint_subscriptions SET status = 'past_due', failed_attempts = ?, next_attempt_at = ?, updated_at = datetime('now')
        WHERE id = ?
    `).run(attempts, toSql(new Date(now.getTime() + 24 * HOUR_MS)), sub.id);
    return {
        result: `renewal ${orderId} failed (${attempts}/${MAX_ATTEMPTS}): ${reply?.message || reply?.status || 'unknown'}`,
        userId: sub.discord_id,
        change: attempts === 1 ? 'payment_failed' : undefined,
    };
}

/** Charges every subscription whose period is over. Returns the outcomes. */
async function renewDue(now = new Date(), charge = epoint.chargeSavedCard) {
    const due = db.prepare(`
        SELECT * FROM epoint_subscriptions
        WHERE status IN ('active', 'past_due') AND current_period_end <= ?
          AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
        ORDER BY current_period_end
    `).all(toSql(now), toSql(now));
    const outcomes = [];
    for (const sub of due) {
        let outcome;
        try {
            outcome = await renewOne(sub, now, charge);
        } catch (err) {
            outcome = { result: `renewal of #${sub.id} errored: ${err.message}` };
            console.error('[Billing] Renewal failed:', sub.id, err);
        }
        console.log(`[Billing] ${outcome.result}`);
        outcomes.push(outcome);
    }
    return outcomes;
}

async function notify(client, outcome) {
    const { userId, change } = outcome;
    if (!client || !change) return;
    const logChannelId = process.env.OWNER_LOG_CHANNEL_ID;
    const log = async text => {
        if (!logChannelId) return;
        const channel = await client.channels.fetch(logChannelId).catch(() => null);
        await channel?.send({ content: text, allowedMentions: { parse: [] } }).catch(() => {});
    };
    const dm = (key, vars) => client.users.fetch(userId).then(u => u.send(t(getUserLanguage(userId), key, vars))).catch(() => {});
    const planEmoji = plan => (plan === 'pro' ? PlanEmojis.pro : PlanEmojis.plus);
    const planName = plan => `${planEmoji(plan)} ${t(getUserLanguage(userId), plan === 'pro' ? 'planNamePro' : 'planNamePlus')}`;

    if (change === 'activated') {
        require('../utils/premiumCheck').syncPremiumRole(client, userId, true).catch(() => {});
        await dm('epointActivatedDm', { plan: planName(outcome.plan) });
        await log(`💰 New ${planEmoji(outcome.plan)} ${outcome.plan === 'pro' ? 'Pomo Pro' : 'Pomo Plus'}: <@${userId}>`);
    } else if (change === 'pass_activated') {
        require('../utils/premiumCheck').syncPremiumRole(client, userId, true).catch(() => {});
        await dm('epointPassActivatedDm', { plan: planName(outcome.plan), until: `<t:${Math.floor(outcome.until.getTime() / 1000)}:D>` });
        await log(`💰 New ${planEmoji(outcome.plan)} ${outcome.plan === 'pro' ? 'Pomo Pro' : 'Pomo Plus'} 30-day pass: <@${userId}>`);
    } else if (change === 'renewed') {
        await log(`🔁 Renewed ${planEmoji(outcome.plan)} ${outcome.plan === 'pro' ? 'Pomo Pro' : 'Pomo Plus'}: <@${userId}>`);
    } else if (change === 'payment_failed') {
        await dm('epointPaymentFailedDm');
        await log(`⚠️ Renewal payment failed: <@${userId}>`);
    } else if (change === 'ended') {
        require('../utils/premiumCheck').syncPremiumRole(client, userId, false).catch(() => {});
        await dm('premiumExpiryDm');
        await log(`📉 Plan ended: <@${userId}> (${outcome.result})`);
    } else if (change === 'held') {
        await log(`🚨 Epoint pass paid by <@${userId}> while they have a higher free plan; nothing was applied, refund it: ${outcome.result}`);
    } else if (change === 'mismatch') {
        await log(`🚨 Epoint payment with an unexpected amount for <@${userId}>: ${outcome.result}`);
    }
}

async function processQueue(client) {
    const rows = db.prepare(`
        SELECT id, payload FROM billing_events
        WHERE provider = ? AND processed_at IS NULL ORDER BY id LIMIT 25
    `).all(PROVIDER);
    for (const row of rows) {
        let outcome;
        try {
            outcome = applyPaymentResult(JSON.parse(row.payload));
        } catch (err) {
            outcome = { result: `error: ${err.message}` };
            console.error('[Billing] Event failed:', row.id, err);
        }
        db.prepare("UPDATE billing_events SET processed_at = datetime('now'), result = ? WHERE id = ?").run(outcome.result.slice(0, 500), row.id);
        console.log(`[Billing] #${row.id}: ${outcome.result}`);
        await notify(client, outcome).catch(() => {});
    }
    return rows.length;
}

function startBillingProcessor(client) {
    let queueRunning = false;
    let renewRunning = false;
    const queueTick = async () => {
        if (queueRunning) return;
        queueRunning = true;
        try { await processQueue(client); } catch (err) { console.error('[Billing] Queue error:', err.message); }
        queueRunning = false;
    };
    const renewTick = async () => {
        if (renewRunning || !epoint.configured()) return;
        renewRunning = true;
        try {
            for (const outcome of await renewDue()) await notify(client, outcome).catch(() => {});
        } catch (err) {
            console.error('[Billing] Renewal job error:', err.message);
        }
        renewRunning = false;
    };
    queueTick();
    setInterval(queueTick, QUEUE_POLL_MS);
    setInterval(renewTick, RENEW_POLL_MS);
    console.log(`[Billing] Epoint processor started (renewals ${epoint.configured() ? 'on' : 'off: EPOINT keys missing'}).`);
}

/** Takes back the 30 days a refunded pass added; passes stack, so it shortens the running one. */
function takeBackPass(order, now) {
    const userId = order.discord_id;
    const ent = getPremiumEntitlement(userId);
    if (!(ent?.status === 'active' && String(ent.provider_ref || '').startsWith(PASS_REF))) {
        return { result: `order ${order.order_id} refunded; no pass was running`, userId };
    }
    const until = new Date(fromSql(ent.expires_at).getTime() - PASS_DAYS * 86400000);
    if (until <= now) {
        revokeProAccess(userId, GRANTED_BY, `refund ${order.order_id}`);
        return { result: `order ${order.order_id} refunded; pass removed`, userId, change: 'refunded' };
    }
    db.prepare("UPDATE premium_entitlements SET expires_at = ?, updated_at = datetime('now') WHERE user_id = ?").run(toSql(until), userId);
    return { result: `order ${order.order_id} refunded; pass now ends ${until.toISOString()}`, userId };
}

/** Ends the subscription a refunded payment belonged to, and the plan it gave (Refund Policy). */
function takeBackSubscription(order) {
    const userId = order.discord_id;
    const sub = order.subscription_id ? db.prepare('SELECT * FROM epoint_subscriptions WHERE id = ?').get(order.subscription_id) : null;
    if (sub && ['active', 'past_due'].includes(sub.status)) {
        db.prepare("UPDATE epoint_subscriptions SET status = 'refunded', next_attempt_at = NULL, updated_at = datetime('now') WHERE id = ?").run(sub.id);
    }
    const ent = getPremiumEntitlement(userId);
    if (sub && ent?.status === 'active' && ent.provider_ref === `epoint:${sub.id}`) {
        revokeProAccess(userId, GRANTED_BY, `refund ${order.order_id}`);
        return { result: `order ${order.order_id} refunded; subscription #${sub.id} and its plan ended`, userId, change: 'refunded' };
    }
    return { result: `order ${order.order_id} refunded; subscription #${sub?.id ?? '-'} ended, its plan was no longer running`, userId };
}

const reverseWithEpoint = ({ transaction, amount }) =>
    epoint.post('/api/1/reverse', { language: 'en', transaction, amount: Number(amount), currency: 'AZN' });

/**
 * Refunds a paid order in full through Epoint's reverse API, then takes back what it gave:
 * a pass loses its 30 days, a subscription payment ends the subscription and its plan.
 * Nothing changes here unless Epoint confirms the reverse. Used by scripts/ops (owner only).
 */
async function refundOrder(orderId, { reverse = reverseWithEpoint, now = new Date() } = {}) {
    const order = db.prepare('SELECT * FROM epoint_orders WHERE order_id = ?').get(orderId);
    if (!order) throw new Error(`unknown order ${orderId}`);
    if (!['success', 'review'].includes(order.status)) throw new Error(`order ${orderId} is '${order.status}', not a paid order`);
    if (!order.transaction_id) throw new Error(`order ${orderId} has no Epoint transaction id`);

    const reply = await reverse({ transaction: order.transaction_id, amount: order.amount });
    if (reply?.status !== 'success') {
        throw new Error(`Epoint did not reverse ${order.transaction_id}: ${reply?.message || reply?.status || 'no answer'} (trace ${reply?.trace_id || '-'})`);
    }

    return db.transaction(() => {
        db.prepare("UPDATE epoint_orders SET status = 'refunded', result = ?, updated_at = datetime('now') WHERE order_id = ?")
            .run(`refunded ${order.amount} AZN (was ${order.status}); trace ${reply.trace_id || '-'}`, orderId);
        // A held payment gave nothing
        if (order.status === 'review') return { result: `order ${orderId} refunded; it had given nothing`, userId: order.discord_id };
        return order.cycle === 'pass' ? takeBackPass(order, now) : takeBackSubscription(order);
    })();
}

module.exports = { addPeriod, applyPaymentResult, refundOrder, renewDue, processQueue, startBillingProcessor };
