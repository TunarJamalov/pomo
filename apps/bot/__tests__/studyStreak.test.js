/**
 * Streak protection: every missed day needs its own Streak Shield (item, Loyal Dog
 * or Pro shield); a short supply breaks the streak without spending anything.
 */
const { initDatabase, db, getOrCreateUser, updateUser } = require('../utils/database');
const { grantProAccess } = require('../utils/premiumManager');
const { applyStudyStreak } = require('../utils/studyStreak');

beforeAll(() => initDatabase());

let n = 0;
const DAY = 86400000;
const daysAgo = d => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
const shields = userId => db.prepare(
    "SELECT COALESCE(SUM(quantity), 0) AS n FROM inventory WHERE user_id = ? AND item_key = 'streak_shield'",
).get(userId).n;
const proLeft = userId => db.prepare('SELECT streak_shields_remaining AS n FROM users WHERE discord_id = ?').get(userId).n;

/** A user on a 10-day streak who last studied `lastStudied` days ago, holding `items` shields. */
function userWith({ lastStudied, items = 0, pro = false }) {
    const id = `streak_user_${++n}`;
    getOrCreateUser(id);
    updateUser(id, { streak: 10, last_study_date: daysAgo(lastStudied), last_loyal_dog_date: null });
    if (items) db.prepare("INSERT INTO inventory (user_id, item_key, quantity) VALUES (?, 'streak_shield', ?)").run(id, items);
    if (pro) grantProAccess(id, 30, 'TEST');
    return id;
}
const study = (id, pet = null) => applyStudyStreak(id, db.prepare('SELECT * FROM users WHERE discord_id = ?').get(id), pet);

describe('streak shields cover one missed day each', () => {
    test('studying the next day needs no shield', () => {
        const id = userWith({ lastStudied: 1, items: 2 });
        expect(study(id)).toMatchObject({ streak: 11, protectedBy: null });
        expect(shields(id)).toBe(2);
    });

    test('one missed day spends one shield', () => {
        const id = userWith({ lastStudied: 2, items: 2 });
        expect(study(id)).toMatchObject({ streak: 11, protectedBy: 'item_shield', protectedDays: 1 });
        expect(shields(id)).toBe(1);
    });

    test('three missed days spend three shields', () => {
        const id = userWith({ lastStudied: 4, items: 3 });
        expect(study(id)).toMatchObject({ streak: 11, protectedDays: 3 });
        expect(shields(id)).toBe(0);
    });

    test('not enough shields: the streak breaks and the shields are kept', () => {
        const id = userWith({ lastStudied: 11, items: 1 });
        expect(study(id)).toMatchObject({ streak: 1, protectedBy: null });
        expect(shields(id)).toBe(1);
    });

    test('items, the Loyal Dog and Pro shields add up, in that order', () => {
        const id = userWith({ lastStudied: 4, items: 1, pro: true });
        const out = study(id, { pet_key: 'loyal_dog' });
        expect(out).toMatchObject({ streak: 11, protectedBy: 'item_shield', protectedDays: 3 });
        expect(shields(id)).toBe(0);
        expect(proLeft(id)).toBe(2);
        expect(db.prepare('SELECT last_loyal_dog_date AS d FROM users WHERE discord_id = ?').get(id).d).toBe(daysAgo(0));
    });

    test('Pro shields alone cover up to three missed days a month', () => {
        const id = userWith({ lastStudied: 3, pro: true });
        expect(study(id)).toMatchObject({ streak: 11, protectedBy: 'pro_shield', protectedDays: 2 });
        expect(proLeft(id)).toBe(1);

        const long = userWith({ lastStudied: 5, pro: true });
        expect(study(long)).toMatchObject({ streak: 1 });
        expect(proLeft(long)).toBe(3);
    });
});
