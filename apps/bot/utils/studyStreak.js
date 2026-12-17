/**
 * Shared "user studied today" bookkeeping for solo, voice and team sessions:
 * streak continuation/protection and retention tracking.
 */

const { db, updateUser, recordStreakBreak } = require('./database');
const { getStreakProgress } = require('./streakPolicy');
const { Pets } = require('./constants');
const { consumeProStreakShields, proStreakShieldsLeft } = require('./premiumManager');

const MS_PER_DAY = 86400000;

function toEpochDay(dateOnly) {
    return dateOnly ? Math.floor(new Date(`${dateOnly}T00:00:00Z`).getTime() / MS_PER_DAY) : null;
}

/**
 * Update streak for a completed study session. When the user skipped days,
 * the downtime grace applies first; otherwise each missed day needs one
 * protection (streak_shield items, then Loyal Dog, then Pro streak shields).
 * Returns { streak, protectedBy, protectedDays } where protectedBy is null or
 * the first source used: 'item_shield' | 'loyal_dog' | 'pro_shield'.
 */
function applyStudyStreak(userId, user, activePet) {
    const today = new Date().toISOString().slice(0, 10);
    const todayDay = Math.floor(Date.now() / MS_PER_DAY);
    const lastDay = toEpochDay(user.last_study_date);
    let streak = user.streak || 0;
    let protectedBy = null;
    let protectedDays = 0;

    if (lastDay === todayDay) return { streak, protectedBy };

    if (lastDay === todayDay - 1) {
        streak += 1;
    } else if (getStreakProgress(user).action === 'downtime_grace') {
        streak = getStreakProgress(user).streak;
    } else {
        // Every missed day needs its own protection; a short supply breaks the streak and spends nothing
        const missed = lastDay === null ? null : todayDay - lastDay - 1;
        const plan = missed ? planStreakProtection(userId, user, activePet, todayDay, missed) : null;

        if (plan) {
            spendStreakProtection(userId, plan, today);
            streak += 1;
            protectedBy = plan.items ? 'item_shield' : plan.dog ? 'loyal_dog' : 'pro_shield';
            protectedDays = missed;
        } else {
            const gapDays = lastDay === null ? null : todayDay - lastDay;
            recordStreakBreak(userId, user.streak, gapDays);
            streak = 1;
        }
    }

    updateUser(userId, { streak, last_study_date: today });
    return { streak, protectedBy, protectedDays };
}

/**
 * Which protections cover `missed` days, used in order: Streak Shield items, the Loyal Dog
 * (one day, once a week), then Pro streak shields (only for a running streak).
 * Returns { items, dog, pro } or null when they can't cover every missed day.
 */
function planStreakProtection(userId, user, activePet, todayDay, missed) {
    const items = db.prepare(`
        SELECT COALESCE(SUM(quantity), 0) AS n FROM inventory
        WHERE user_id = ? AND item_key = 'streak_shield' AND quantity > 0
    `).get(userId).n;
    const petInfo = activePet ? Pets[activePet.pet_key] : null;
    const lastGuardDay = toEpochDay(user.last_loyal_dog_date);
    const dog = petInfo?.special === 'streak_guard' && (lastGuardDay === null || todayDay - lastGuardDay >= 7) ? 1 : 0;
    const pro = (user.streak || 0) > 0 ? proStreakShieldsLeft(userId) : 0;
    if (items + dog + pro < missed) return null;

    const useItems = Math.min(items, missed);
    const useDog = Math.min(dog, missed - useItems);
    return { items: useItems, dog: useDog, pro: missed - useItems - useDog };
}

function spendStreakProtection(userId, plan, today) {
    db.transaction(() => {
        let left = plan.items;
        const rows = db.prepare(`
            SELECT id, quantity FROM inventory WHERE user_id = ? AND item_key = 'streak_shield' AND quantity > 0 ORDER BY id
        `).all(userId);
        for (const row of rows) {
            if (left <= 0) break;
            const take = Math.min(row.quantity, left);
            if (take === row.quantity) db.prepare('DELETE FROM inventory WHERE id = ?').run(row.id);
            else db.prepare('UPDATE inventory SET quantity = quantity - ? WHERE id = ?').run(take, row.id);
            left -= take;
        }
        if (plan.dog) updateUser(userId, { last_loyal_dog_date: today });
        if (plan.pro) consumeProStreakShields(userId, plan.pro);
    })();
}

/**
 * Record that the user completed a session (drives daily-habit DMs,
 * re-activation campaigns and day-1/7/30 retention stats).
 */
function recordSessionActivity(userId) {
    try {
        db.prepare(`
            UPDATE users
            SET last_session_at = datetime('now'),
                session_count = COALESCE(session_count, 0) + 1,
                day1_retained = CASE WHEN julianday('now') - julianday(created_at) >= 1 THEN 1 ELSE day1_retained END,
                day7_retained = CASE WHEN julianday('now') - julianday(created_at) >= 7 THEN 1 ELSE day7_retained END,
                day30_retained = CASE WHEN julianday('now') - julianday(created_at) >= 30 THEN 1 ELSE day30_retained END
            WHERE discord_id = ?
        `).run(userId);
    } catch (err) {
        console.error('[STREAK] Retention tracking error:', err.message);
    }
}

module.exports = { applyStudyStreak, recordSessionActivity };
