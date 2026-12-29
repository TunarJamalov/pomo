/**
 * Focus Roles: rules, member stats, and syncing roles on a fake guild.
 */
const { initDatabase, db, getOrCreateUser } = require('../utils/database');
const focusRoles = require('../utils/focusRoles');

beforeAll(() => initDatabase());

const NOW = new Date('2026-06-15T12:00:00Z');
const GUILD = 'fr_guild';
const sql = date => date.toISOString().slice(0, 19).replace('T', ' ');
const daysAgo = d => new Date(NOW.getTime() - d * 86400000);

function study(userId, minutes, when, guildId = GUILD) {
    getOrCreateUser(userId);
    db.prepare(`
        INSERT INTO study_sessions (user_id, guild_id, duration, title, started_at, completed) VALUES (?, ?, ?, 'Focus', ?, 1)
    `).run(userId, guildId, minutes, sql(when));
}
function voice(userId, minutes, when) {
    getOrCreateUser(userId);
    db.prepare(`
        INSERT INTO voice_sessions (user_id, guild_id, channel_id, started_at, ended_at, credited_minutes, status)
        VALUES (?, ?, 'fr_vc', ?, ?, ?, 'completed')
    `).run(userId, GUILD, sql(when), sql(when), minutes);
}

/** A guild whose members are Sets of role ids; counts member fetches. */
function fakeGuild({ canManage = true, roles = ['r_scholar', 'r_week', 'r_days'] } = {}) {
    const roleMap = new Map([[GUILD, { id: GUILD, position: 0 }], ['r_high', { id: 'r_high', position: 10 }]]);
    roles.forEach((id, i) => roleMap.set(id, { id, position: i + 1, managed: false }));
    const members = new Map();
    const guild = {
        id: GUILD,
        fetches: 0,
        memberRoles: id => members.get(id) || new Set(),
        give: (id, role) => { if (!members.has(id)) members.set(id, new Set()); members.get(id).add(role); },
        roles: { cache: { get: id => roleMap.get(id), has: id => roleMap.has(id) } },
        members: {
            me: { permissions: { has: () => canManage }, roles: { highest: { position: 5 } } },
            fetch: async id => {
                guild.fetches++;
                if (!members.has(id)) members.set(id, new Set());
                const set = members.get(id);
                return { roles: { cache: { has: r => set.has(r) }, add: async r => set.add(r), remove: async r => set.delete(r) } };
            },
        },
    };
    return guild;
}

beforeEach(() => {
    db.prepare('DELETE FROM focus_roles WHERE guild_id = ?').run(GUILD);
    db.prepare('DELETE FROM focus_role_grants WHERE guild_id = ?').run(GUILD);
    db.prepare("DELETE FROM study_sessions WHERE user_id LIKE 'fr_%'").run();
    db.prepare("DELETE FROM voice_sessions WHERE user_id LIKE 'fr_%'").run();
});

describe('member stats', () => {
    test('count solo and voice focus in this server only, by hours and by days', () => {
        study('fr_a', 60, daysAgo(0));
        study('fr_a', 60, daysAgo(0));
        voice('fr_a', 90, daysAgo(3));
        study('fr_a', 300, daysAgo(20));
        study('fr_a', 500, daysAgo(1), 'other_guild');

        const a = focusRoles.memberStats(GUILD, NOW).get('fr_a');
        expect(a).toMatchObject({ totalMinutes: 510, minutes7d: 210, days7d: 2, days30d: 3 });
    });
});

describe('rules', () => {
    test('amount limits and at most 10 rules a server', () => {
        expect(focusRoles.saveRule(GUILD, 'r1', 'days_7d', 8).reason).toBe('threshold');
        for (let i = 0; i < 10; i++) expect(focusRoles.saveRule(GUILD, `r${i}`, 'hours_total', i + 1).ok).toBe(true);
        expect(focusRoles.saveRule(GUILD, 'r_extra', 'hours_total', 1).reason).toBe('limit');
        // Changing an existing rule is still allowed
        expect(focusRoles.saveRule(GUILD, 'r0', 'hours_7d', 5)).toEqual({ ok: true, updated: true });
    });
});

describe('sync', () => {
    test('gives the role to members who qualify, once', async () => {
        study('fr_a', 180, daysAgo(2));
        study('fr_b', 30, daysAgo(2));
        focusRoles.saveRule(GUILD, 'r_scholar', 'hours_total', 2);
        const guild = fakeGuild();

        expect(await focusRoles.syncGuild(guild, NOW)).toMatchObject({ added: 1, removed: 0 });
        expect(guild.memberRoles('fr_a').has('r_scholar')).toBe(true);
        expect(guild.memberRoles('fr_b').has('r_scholar')).toBe(false);

        const fetches = guild.fetches;
        expect(await focusRoles.syncGuild(guild, NOW)).toMatchObject({ added: 0, removed: 0 });
        expect(guild.fetches).toBe(fetches);
    });

    test('weekly and day roles are taken back when members drop below', async () => {
        study('fr_a', 600, daysAgo(1));
        focusRoles.saveRule(GUILD, 'r_week', 'hours_7d', 5);
        const guild = fakeGuild();
        await focusRoles.syncGuild(guild, NOW);
        expect(guild.memberRoles('fr_a').has('r_week')).toBe(true);

        // Eight days later the 10 hours are outside the window
        expect(await focusRoles.syncGuild(guild, new Date(NOW.getTime() + 8 * 86400000))).toMatchObject({ removed: 1 });
        expect(guild.memberRoles('fr_a').has('r_week')).toBe(false);
    });

    test('a role an admin gave by hand is never taken away', async () => {
        study('fr_a', 600, daysAgo(1));
        focusRoles.saveRule(GUILD, 'r_week', 'hours_7d', 5);
        const guild = fakeGuild();
        guild.give('fr_a', 'r_week');
        await focusRoles.syncGuild(guild, NOW);

        await focusRoles.syncGuild(guild, new Date(NOW.getTime() + 8 * 86400000));
        expect(guild.memberRoles('fr_a').has('r_week')).toBe(true);
        expect(db.prepare('SELECT COUNT(*) AS n FROM focus_role_grants WHERE guild_id = ?').get(GUILD).n).toBe(0);
    });

    test('without Manage Roles nothing changes and nobody is fetched', async () => {
        study('fr_a', 600, daysAgo(1));
        focusRoles.saveRule(GUILD, 'r_scholar', 'hours_total', 1);
        const guild = fakeGuild({ canManage: false });
        expect(await focusRoles.syncGuild(guild, NOW)).toMatchObject({ added: 0, skipped: 1 });
        expect(guild.fetches).toBe(0);
        expect(focusRoles.roleProblem(fakeGuild(), fakeGuild().roles.cache.get('r_high'))).toBe('too_high');
    });

    test('removing a rule takes its role back; a role deleted in Discord drops its rule', async () => {
        study('fr_a', 600, daysAgo(1));
        focusRoles.saveRule(GUILD, 'r_scholar', 'hours_total', 1);
        const guild = fakeGuild();
        await focusRoles.syncGuild(guild, NOW);

        const holders = focusRoles.deleteRule(GUILD, 'r_scholar');
        expect(holders).toEqual(['fr_a']);
        expect(await focusRoles.takeBackRole(guild, 'r_scholar', holders)).toBe(1);
        expect(guild.memberRoles('fr_a').has('r_scholar')).toBe(false);

        focusRoles.saveRule(GUILD, 'r_gone', 'hours_total', 1);
        await focusRoles.syncGuild(fakeGuild(), NOW);
        expect(focusRoles.listRules(GUILD)).toEqual([]);
    });
});
