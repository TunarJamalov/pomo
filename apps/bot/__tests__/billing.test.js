const { initDatabase, db, getOrCreateUser, grantPremium, getPremiumEntitlement, extendPremiumUntil } = require('../utils/database');
const { addPeriod, applyPaymentResult, renewDue } = require('../services/billingProcessor');
const { sign, encode, verifyAndDecode } = require('../utils/epoint');
const { buyButtons, checkoutConfigured, manageUrl } = require('../utils/billing');
const { triggerUpsell } = require('../utils/upsellManager');

const USER = '100000000000000001';
// Far in the future: plan expiry is checked against SQLite's real clock, so a past NOW
// would make every granted plan look expired already
const NOW = new Date(Date.UTC(2099, 9, 15, 12));

beforeAll(() => initDatabase());
beforeEach(() => {
    db.exec(`
        DELETE FROM epoint_orders; DELETE FROM epoint_subscriptions;
        DELETE FROM premium_entitlements WHERE user_id LIKE '1000%';
    `);
    getOrCreateUser(USER);
    db.prepare('UPDATE users SET streak_shields_remaining = 0 WHERE discord_id = ?').run(USER);
    delete process.env.PRO_SALES_OPEN;
});

function order(orderId, { plan = 'pro', cycle = 'monthly', amount = '3.49' } = {}) {
    db.prepare("INSERT INTO epoint_orders (order_id, discord_id, plan, cycle, amount) VALUES (?, ?, ?, ?, ?)")
        .run(orderId, USER, plan, cycle, amount);
}
const paid = (orderId, extra = {}) => ({
    order_id: orderId, status: 'success', amount: 3.49, transaction: `te_${orderId}`,
    card_id: 'card_abc', card_mask: '416973******1234', operation_code: '200', ...extra,
});
const subscription = () => db.prepare('SELECT * FROM epoint_subscriptions WHERE discord_id = ? ORDER BY id DESC').get(USER);
const expiry = () => new Date(`${getPremiumEntitlement(USER).expires_at.replace(' ', 'T')}Z`);
const later = days => new Date(NOW.getTime() + days * 86400000);

describe('Epoint signatures', () => {
    test('match the example in the Epoint docs', () => {
        const data = 'eyJwdWJsaWNfa2V5IjoiaTAwMDAwMDAwMSIsImFtb3VudCI6IjMwLjc1IiwiY3VycmVuY3kiOiJBWk4iLCJkZXNjcmlwdGlvbiI6InRlc3QgcGF5bWVudCIsIm9yZGVyX2lkIjoiMSJ9';
        expect(sign(data, 'd3hjsl38sd8kdfhbcea0be04eafde9e8e2bad2fb092d')).toBe('a76GNudqblZtV8qF199hctA+cG0=');
    });

    test('a callback is decoded only with the right signature', () => {
        const data = encode({ order_id: 'o1', status: 'success' });
        expect(verifyAndDecode(data, sign(data, 'secret'), 'secret')).toEqual({ order_id: 'o1', status: 'success' });
        expect(verifyAndDecode(data, sign(data, 'other'), 'secret')).toBeNull();
        expect(verifyAndDecode(encode({ order_id: 'o2' }), sign(data, 'secret'), 'secret')).toBeNull();
    });
});

describe('first payment', () => {
    test('opens a subscription with the saved card and turns Pro on, with shields', () => {
        order('o1');
        const out = applyPaymentResult(paid('o1'), NOW);
        expect(out).toMatchObject({ change: 'activated', plan: 'pro', userId: USER });
        expect(subscription()).toMatchObject({ plan: 'pro', cycle: 'monthly', amount: '3.49', card_id: 'card_abc', status: 'active', current_period_end: '2099-11-15 12:00:00' });
        expect(getPremiumEntitlement(USER)).toMatchObject({ status: 'active', source: 'epoint', plan_key: 'pro' });
        // period end + 3 days grace
        expect(expiry().toISOString()).toBe('2099-11-18T12:00:00.000Z');
        expect(db.prepare('SELECT streak_shields_remaining AS n FROM users WHERE discord_id = ?').get(USER).n).toBe(3);
    });

    test('Plus gets its plan and no shields; yearly runs a year', () => {
        order('o1', { plan: 'plus', cycle: 'yearly', amount: '19.99' });
        applyPaymentResult(paid('o1', { amount: '19.99' }), NOW);
        expect(getPremiumEntitlement(USER).plan_key).toBe('plus');
        expect(subscription().current_period_end).toBe('2100-10-15 12:00:00');
        expect(db.prepare('SELECT streak_shields_remaining AS n FROM users WHERE discord_id = ?').get(USER).n).toBe(0);
    });

    test('the same callback twice changes nothing the second time', () => {
        order('o1');
        applyPaymentResult(paid('o1'), NOW);
        expect(applyPaymentResult(paid('o1'), later(5)).result).toMatch(/already applied/);
        expect(db.prepare('SELECT COUNT(*) AS n FROM epoint_subscriptions').get().n).toBe(1);
    });

    test('a failed payment, an unknown order or a wrong amount grant nothing', () => {
        order('o1');
        expect(applyPaymentResult({ order_id: 'o1', status: 'failed', message: 'declined' }, NOW).change).toBeUndefined();
        expect(db.prepare("SELECT status FROM epoint_orders WHERE order_id = 'o1'").get().status).toBe('failed');
        expect(applyPaymentResult(paid('nope'), NOW).result).toMatch(/unknown order/);
        order('o2');
        expect(applyPaymentResult(paid('o2', { amount: 0.01 }), NOW).change).toBe('mismatch');
        expect(getPremiumEntitlement(USER)?.status).not.toBe('active');
    });
});

describe('30-day pass', () => {
    const { expiryDmKey } = require('../utils/premiumManager');
    const pass = (orderId, plan = 'pro') => order(orderId, { plan, cycle: 'pass', amount: plan === 'pro' ? '3.99' : '2.99' });
    const passPaid = (orderId, plan = 'pro') => paid(orderId, { amount: plan === 'pro' ? 3.99 : 2.99, card_id: undefined });
    const shields = () => db.prepare('SELECT streak_shields_remaining AS n FROM users WHERE discord_id = ?').get(USER).n;

    test('gives the plan for exactly 30 days, with no subscription and nothing to renew', async () => {
        pass('p1');
        const out = applyPaymentResult(passPaid('p1'), NOW);

        expect(out).toMatchObject({ change: 'pass_activated', plan: 'pro', userId: USER });
        expect(expiry().toISOString()).toBe(later(30).toISOString());
        expect(getPremiumEntitlement(USER)).toMatchObject({ status: 'active', source: 'epoint', plan_key: 'pro', provider_ref: 'epoint-pass:p1' });
        expect(subscription()).toBeUndefined();
        expect(db.prepare('SELECT status FROM epoint_orders WHERE order_id = ?').get('p1').status).toBe('success');
        expect(shields()).toBe(3);
        // Nothing is ever charged for a pass
        const charge = jest.fn();
        await renewDue(later(31), charge);
        expect(charge).not.toHaveBeenCalled();
    });

    test('a second pass starts when the first one ends; the same callback twice adds nothing', () => {
        pass('p1', 'plus');
        applyPaymentResult(passPaid('p1', 'plus'), NOW);
        pass('p2', 'plus');
        applyPaymentResult(passPaid('p2', 'plus'), later(10));
        applyPaymentResult(passPaid('p2', 'plus'), later(10));

        expect(expiry().toISOString()).toBe(later(60).toISOString());
        expect(getPremiumEntitlement(USER).plan_key).toBe('plus');
        expect(shields()).toBe(0);
    });

    test('a Plus pass never turns a running Pro pass into Plus', () => {
        pass('p1', 'pro');
        applyPaymentResult(passPaid('p1', 'pro'), NOW);
        pass('p2', 'plus');
        applyPaymentResult(passPaid('p2', 'plus'), later(5));

        expect(getPremiumEntitlement(USER).plan_key).toBe('pro');
        expect(expiry().toISOString()).toBe(later(60).toISOString());
    });

    test('a pass bought during a free trial starts now instead of after it', () => {
        grantPremium({ userId: USER, durationDays: 7, grantedBy: 'TRIAL', source: 'trial', planKey: 'pro' });
        pass('p1', 'plus');
        applyPaymentResult(passPaid('p1', 'plus'), NOW);
        expect(getPremiumEntitlement(USER)).toMatchObject({ plan_key: 'plus', provider_ref: 'epoint-pass:p1' });
    });

    test('a Plus pass never takes away a free Pro plan given by hand: the payment is held for a refund', () => {
        extendPremiumUntil({ userId: USER, until: later(100), grantedBy: 'ADMIN', source: 'manual_beta', planKey: 'pro' });
        pass('p1', 'plus');
        const out = applyPaymentResult(passPaid('p1', 'plus'), NOW);

        expect(out).toMatchObject({ change: 'held', userId: USER });
        expect(getPremiumEntitlement(USER)).toMatchObject({ plan_key: 'pro', source: 'manual_beta', provider_ref: null });
        expect(expiry().toISOString()).toBe(later(100).toISOString());
        expect(db.prepare('SELECT status FROM epoint_orders WHERE order_id = ?').get('p1').status).toBe('review');
    });

    test('a pass bought during a free plan of the same level starts when that plan ends', () => {
        extendPremiumUntil({ userId: USER, until: later(100), grantedBy: 'ADMIN', source: 'manual_beta', planKey: 'pro_beta' });
        pass('p1', 'pro');
        const out = applyPaymentResult(passPaid('p1', 'pro'), NOW);

        expect(out).toMatchObject({ change: 'pass_activated', plan: 'pro' });
        expect(out.until.toISOString()).toBe(later(130).toISOString());
        expect(expiry().toISOString()).toBe(later(130).toISOString());
        expect(getPremiumEntitlement(USER)).toMatchObject({ plan_key: 'pro', provider_ref: 'epoint-pass:p1' });
    });

    test('a subscription that ends never takes away a paid pass', async () => {
        db.prepare(`
            INSERT INTO epoint_subscriptions (discord_id, plan, cycle, amount, card_id, status, current_period_end, cancel_at_period_end)
            VALUES (?, 'plus', 'monthly', '2.49', 'card_abc', 'active', ?, 1)
        `).run(USER, '2099-10-16 12:00:00');
        pass('p1');
        applyPaymentResult(passPaid('p1'), NOW);

        const outcomes = await renewDue(later(2), jest.fn());
        expect(outcomes[0].result).toMatch(/canceled/);
        expect(getPremiumEntitlement(USER)).toMatchObject({ status: 'active', provider_ref: 'epoint-pass:p1' });
    });

    test('a pass that ends gets its own DM, pointing to the pricing page', () => {
        expect(expiryDmKey('epoint', 'epoint-pass:p1')).toBe('epointPassEndedDm');
        expect(expiryDmKey('epoint', 'epoint:7')).toBe('premiumExpiryDm');
        expect(expiryDmKey('trial', null)).toBe('proTrialEndedDm');
    });
});

describe('renewals', () => {
    function subscribe() {
        order('o1');
        applyPaymentResult(paid('o1'), NOW);
    }
    const ok = jest.fn(async ({ orderId, amount }) => ({ status: 'success', transaction: `te_${orderId}`, amount: Number(amount) }));
    const declined = jest.fn(async () => ({ status: 'failed', message: 'Insufficient funds' }));
    beforeEach(() => { ok.mockClear(); declined.mockClear(); });

    test('nothing is charged before the period ends', async () => {
        subscribe();
        expect(await renewDue(later(29), ok)).toEqual([]);
        expect(ok).not.toHaveBeenCalled();
    });

    test('a due subscription charges the saved card and moves to the next period', async () => {
        subscribe();
        const [out] = await renewDue(later(31), ok);
        expect(ok).toHaveBeenCalledWith(expect.objectContaining({ cardId: 'card_abc', amount: '3.49' }));
        expect(out.change).toBe('renewed');
        expect(subscription().current_period_end).toBe('2099-12-15 12:00:00');
        expect(expiry().toISOString()).toBe('2099-12-18T12:00:00.000Z');
    });

    test('a declined card is retried daily and the plan ends after the third failure', async () => {
        subscribe();
        expect((await renewDue(later(31), declined))[0].change).toBe('payment_failed');
        expect(subscription()).toMatchObject({ status: 'past_due', failed_attempts: 1 });
        expect(await renewDue(later(31.5), declined)).toEqual([]);
        expect((await renewDue(later(32), declined))[0].change).toBeUndefined();
        const [last] = await renewDue(later(33), declined);
        expect(last.change).toBe('ended');
        expect(subscription().status).toBe('ended');
        expect(getPremiumEntitlement(USER).status).not.toBe('active');
        expect(declined).toHaveBeenCalledTimes(3);
    });

    test('a later success clears the failures', async () => {
        subscribe();
        await renewDue(later(31), declined);
        await renewDue(later(32), ok);
        expect(subscription()).toMatchObject({ status: 'active', failed_attempts: 0, current_period_end: '2099-12-15 12:00:00' });
    });

    test('a cancelled subscription is not charged and its plan ends with the period', async () => {
        subscribe();
        db.prepare('UPDATE epoint_subscriptions SET cancel_at_period_end = 1').run();
        const [out] = await renewDue(later(31), ok);
        expect(ok).not.toHaveBeenCalled();
        expect(out.change).toBe('ended');
        expect(subscription().status).toBe('canceled');
        expect(getPremiumEntitlement(USER).status).not.toBe('active');
    });

    test('no answer from Epoint: wait for the callback instead of charging again', async () => {
        subscribe();
        const silent = jest.fn(async () => { throw new Error('timeout'); });
        await renewDue(later(31), silent);
        const pending = db.prepare("SELECT order_id FROM epoint_orders WHERE kind = 'renewal'").get();
        expect(await renewDue(later(31.1), ok)).toEqual([expect.objectContaining({ result: expect.stringMatching(/waiting/) })]);
        expect(ok).not.toHaveBeenCalled();
        // The callback arrives and settles it
        expect(applyPaymentResult({ order_id: pending.order_id, status: 'success', amount: 3.49 }, later(31.2)).change).toBe('renewed');
        expect(subscription().current_period_end).toBe('2099-12-15 12:00:00');
    });

    test('cancelling never touches Pro that was granted by hand', async () => {
        subscribe();
        grantPremium({ userId: USER, durationDays: 60, grantedBy: 'owner' });
        db.prepare('UPDATE epoint_subscriptions SET cancel_at_period_end = 1').run();
        await renewDue(later(31), ok);
        expect(getPremiumEntitlement(USER).status).toBe('active');
    });
});

test('a month later keeps the day where the month has it', () => {
    expect(addPeriod(new Date('2026-01-31T10:00:00Z'), 'monthly').toISOString()).toBe('2026-02-28T10:00:00.000Z');
    expect(addPeriod(new Date('2028-01-31T10:00:00Z'), 'monthly').toISOString()).toBe('2028-02-29T10:00:00.000Z');
    expect(addPeriod(new Date('2026-12-15T10:00:00Z'), 'monthly').toISOString()).toBe('2027-01-15T10:00:00.000Z');
    expect(addPeriod(new Date('2028-02-29T10:00:00Z'), 'yearly').toISOString()).toBe('2029-02-28T10:00:00.000Z');
});

describe('buying from Discord', () => {
    test('the manage link is the billing page while a subscription runs', () => {
        expect(manageUrl(USER)).toBeNull();
        order('o1');
        applyPaymentResult(paid('o1'), NOW);
        expect(manageUrl(USER)).toBe('https://pomofocus.online/billing');
    });

    test('plan buttons point at the pricing page once sales are open', () => {
        process.env.PRO_SALES_OPEN = 'true';
        const buttons = buyButtons('en').map(b => b.toJSON());
        expect(buttons.map(b => b.url)).toEqual([
            'https://pomofocus.online/pricing?plan=plus#pricing',
            'https://pomofocus.online/pricing?plan=pro#pricing',
        ]);
        expect(buttons[0].label).toContain('2.49 AZN');
    });

    test('no upsell when a plan cannot be bought', async () => {
        expect(checkoutConfigured()).toBe(false);
        const reply = jest.fn();
        const interaction = { user: { id: '1000999' }, locale: 'en', reply, followUp: reply };
        expect(await triggerUpsell(interaction, 'GENERIC')).toBe(false);
        expect(reply).not.toHaveBeenCalled();
    });
});

describe('refunds', () => {
    const { refundOrder } = require('../services/billingProcessor');
    const ok = jest.fn(async () => ({ status: 'success', trace_id: 't1' }));
    const orderRow = id => db.prepare('SELECT * FROM epoint_orders WHERE order_id = ?').get(id);
    const pass = (id, plan = 'plus') => {
        order(id, { plan, cycle: 'pass', amount: plan === 'pro' ? '3.99' : '2.99' });
        applyPaymentResult(paid(id, { amount: plan === 'pro' ? 3.99 : 2.99, card_id: undefined }), NOW);
    };
    beforeEach(() => ok.mockClear());

    test('a refunded pass is taken away, and a later callback for it changes nothing', async () => {
        pass('p1');
        const out = await refundOrder('p1', { reverse: ok, now: later(2) });

        expect(ok).toHaveBeenCalledWith({ transaction: 'te_p1', amount: '2.99' });
        expect(out.change).toBe('refunded');
        expect(orderRow('p1').status).toBe('refunded');
        expect(getPremiumEntitlement(USER).status).not.toBe('active');
        expect(applyPaymentResult(paid('p1', { amount: 2.99 }), later(3)).result).toMatch(/was refunded/);
        expect(getPremiumEntitlement(USER).status).not.toBe('active');
    });

    test('refunding one of two stacked passes takes back only its 30 days', async () => {
        pass('p1');
        pass('p2');
        await refundOrder('p2', { reverse: ok, now: later(1) });
        expect(getPremiumEntitlement(USER).status).toBe('active');
        expect(expiry().toISOString()).toBe(later(30).toISOString());
    });

    test('a refunded subscription payment ends the subscription and its plan', async () => {
        order('s1');
        applyPaymentResult(paid('s1'), NOW);
        await refundOrder('s1', { reverse: ok, now: later(1) });

        expect(subscription().status).toBe('refunded');
        expect(getPremiumEntitlement(USER).status).not.toBe('active');
    });

    test('nothing changes when Epoint does not confirm the reverse; unpaid orders are refused', async () => {
        pass('p1');
        const declined = jest.fn(async () => ({ status: 'failed', message: 'too late' }));
        await expect(refundOrder('p1', { reverse: declined })).rejects.toThrow(/too late/);
        expect(orderRow('p1').status).toBe('success');
        expect(getPremiumEntitlement(USER).status).toBe('active');

        order('n1');
        await expect(refundOrder('n1', { reverse: ok })).rejects.toThrow(/not a paid order/);
        expect(ok).not.toHaveBeenCalled();
    });
});
