/**
 * Focus Roles: server admins tie a Discord role to focus done in their server:
 * all-time hours, hours in the last 7 days, or days studied in the last 7 or 30
 * days. Pomo gives the role when a member qualifies and takes it back when they
 * no longer do. Focus counts like the server leaderboard (solo, team and voice,
 * this server only).
 *
 * focus_role_grants remembers which roles Pomo gave, so a role an admin gave by
 * hand (manual = 1) is never taken away.
 */
const { PermissionFlagsBits } = require('discord.js');
const cron = require('node-cron');
const { db } = require('./database');

const METRICS = {
    hours_total: { label: 'all-time focus hours', unit: 'hours', max: 100000 },
    hours_7d: { label: 'focus hours in the last 7 days', unit: 'hours', max: 168 },
    days_7d: { label: 'days studied in the last 7 days', unit: 'days', max: 7 },
    days_30d: { label: 'days studied in the last 30 days', unit: 'days', max: 30 },
};
const MAX_RULES = 10;
const REASON = 'Pomo Focus Roles';

db.exec(`
    CREATE TABLE IF NOT EXISTS focus_roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        metric TEXT NOT NULL,
        threshold INTEGER NOT NULL,
        created_by TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        UNIQUE(guild_id, role_id)
    );
    CREATE TABLE IF NOT EXISTS focus_role_grants (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        manual INTEGER DEFAULT 0,
        granted_at TEXT DEFAULT (datetime('now')),
        PRIMARY KEY (guild_id, user_id, role_id)
    );
`);

const toSql = date => date.toISOString().slice(0, 19).replace('T', ' ');

function listRules(guildId) {
    return db.prepare('SELECT * FROM focus_roles WHERE guild_id = ? ORDER BY metric, threshold').all(guildId);
}

/** Adds a rule, or changes the rule already tied to that role. Returns { ok, reason?, updated? }. */
function saveRule(guildId, roleId, metric, threshold, createdBy) {
    if (!METRICS[metric]) return { ok: false, reason: 'metric' };
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > METRICS[metric].max) return { ok: false, reason: 'threshold' };
    const existing = db.prepare('SELECT id FROM focus_roles WHERE guild_id = ? AND role_id = ?').get(guildId, roleId);
    if (!existing && listRules(guildId).length >= MAX_RULES) return { ok: false, reason: 'limit' };
    db.prepare(`
        INSERT INTO focus_roles (guild_id, role_id, metric, threshold, created_by) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(guild_id, role_id) DO UPDATE SET metric = excluded.metric, threshold = excluded.threshold
    `).run(guildId, roleId, metric, threshold, createdBy || null);
    return { ok: true, updated: Boolean(existing) };
}

/** Deletes a rule. Returns the users Pomo had given the role to (to take it back), or null if there was no rule. */
function deleteRule(guildId, roleId) {
    return db.transaction(() => {
        const removed = db.prepare('DELETE FROM focus_roles WHERE guild_id = ? AND role_id = ?').run(guildId, roleId).changes;
        if (!removed) return null;
        const holders = db.prepare(`
            SELECT user_id FROM focus_role_grants WHERE guild_id = ? AND role_id = ? AND manual = 0
        `).all(guildId, roleId).map(r => r.user_id);
        db.prepare('DELETE FROM focus_role_grants WHERE guild_id = ? AND role_id = ?').run(guildId, roleId);
        return holders;
    })();
}

/**
 * Focus stats per member of one server, from the same sources as the server
 * leaderboard. Returns Map userId -> { totalMinutes, minutes7d, days7d, days30d }.
 */
function memberStats(guildId, now = new Date()) {
    const rows = db.prepare(`
        WITH f AS (
            SELECT user_id, duration AS m, started_at AS t FROM study_sessions
            WHERE guild_id = @g AND completed = 1 AND title != '__break__'
            UNION ALL
            SELECT tm.user_id, ts.duration, ts.started_at FROM team_members tm
            JOIN team_sessions ts ON ts.id = tm.session_id
            WHERE ts.guild_id = @g AND ts.status = 'completed'
            UNION ALL
            SELECT user_id, credited_minutes, ended_at FROM voice_sessions
            WHERE guild_id = @g AND status = 'completed' AND credited_minutes > 0
        )
        SELECT user_id,
            SUM(m) AS totalMinutes,
            SUM(CASE WHEN t >= @since7 THEN m ELSE 0 END) AS minutes7d,
            COUNT(DISTINCT CASE WHEN date(t) >= date(@today, '-6 days') THEN date(t) END) AS days7d,
            COUNT(DISTINCT CASE WHEN date(t) >= date(@today, '-29 days') THEN date(t) END) AS days30d
        FROM f WHERE m > 0 GROUP BY user_id
    `).all({ g: guildId, since7: toSql(new Date(now.getTime() - 7 * 86400000)), today: toSql(now) });
    return new Map(rows.map(r => [r.user_id, r]));
}

function qualifies(rule, stats) {
    if (!stats) return false;
    if (rule.metric === 'hours_total') return stats.totalMinutes >= rule.threshold * 60;
    if (rule.metric === 'hours_7d') return stats.minutes7d >= rule.threshold * 60;
    if (rule.metric === 'days_7d') return stats.days7d >= rule.threshold;
    if (rule.metric === 'days_30d') return stats.days30d >= rule.threshold;
    return false;
}

/**
 * Role changes each member needs, from the database only: which rule roles they
 * qualify for but Pomo hasn't recorded, and which roles Pomo gave that they no
 * longer qualify for. Returns [{ userId, add: [roleId], remove: [roleId], forget: [roleId] }].
 */
function planChanges(guildId, now = new Date()) {
    const rules = listRules(guildId);
    if (!rules.length) return [];
    const stats = memberStats(guildId, now);
    const grants = new Map();
    for (const g of db.prepare('SELECT user_id, role_id, manual FROM focus_role_grants WHERE guild_id = ?').all(guildId)) {
        if (!grants.has(g.user_id)) grants.set(g.user_id, new Map());
        grants.get(g.user_id).set(g.role_id, g.manual);
    }
    const changes = [];
    for (const userId of new Set([...stats.keys(), ...grants.keys()])) {
        const has = grants.get(userId) || new Map();
        const wanted = new Set(rules.filter(rule => qualifies(rule, stats.get(userId))).map(rule => rule.role_id));
        const add = [...wanted].filter(roleId => !has.has(roleId));
        const remove = [...has].filter(([roleId, manual]) => !wanted.has(roleId) && !manual).map(([roleId]) => roleId);
        // A role an admin gave by hand stops being tracked once the member no longer qualifies; it stays on them
        const forget = [...has].filter(([roleId, manual]) => !wanted.has(roleId) && manual).map(([roleId]) => roleId);
        if (add.length || remove.length || forget.length) changes.push({ userId, add, remove, forget });
    }
    return changes;
}

/** Why Pomo can't manage this role, or null when it can. */
function roleProblem(guild, role) {
    const me = guild.members.me;
    if (!role || role.id === guild.id) return 'everyone';
    if (role.managed) return 'managed';
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles)) return 'no_permission';
    if (role.position >= me.roles.highest.position) return 'too_high';
    return null;
}

const grantRow = db.prepare(`
    INSERT INTO focus_role_grants (guild_id, user_id, role_id, manual) VALUES (?, ?, ?, ?)
    ON CONFLICT(guild_id, user_id, role_id) DO UPDATE SET manual = excluded.manual
`);
const dropRow = db.prepare('DELETE FROM focus_role_grants WHERE guild_id = ? AND user_id = ? AND role_id = ?');

const inFlight = new Map();

/**
 * Brings every member's focus roles in one server up to date. Members are only
 * fetched when something changes. One sync per server at a time: a second call
 * while one runs gets the same result. Resolves to { added, removed, skipped }.
 */
function syncGuild(guild, now = new Date()) {
    if (!inFlight.has(guild.id)) {
        inFlight.set(guild.id, runSync(guild, now).finally(() => inFlight.delete(guild.id)));
    }
    return inFlight.get(guild.id);
}

async function runSync(guild, now) {
    const result = { added: 0, removed: 0, skipped: 0 };
    // A role deleted in Discord takes its rule with it
    for (const rule of listRules(guild.id)) {
        if (!guild.roles.cache.has(rule.role_id)) deleteRule(guild.id, rule.role_id);
    }
    // Roles Pomo can't manage right now (no permission, placed above Pomo): skipped without fetching anyone
    const blocked = new Set(listRules(guild.id)
        .filter(rule => guild.roles.cache.has(rule.role_id) && roleProblem(guild, guild.roles.cache.get(rule.role_id)))
        .map(rule => rule.role_id));
    for (const change of planChanges(guild.id, now)) {
        const { userId, forget } = change;
        for (const roleId of forget) dropRow.run(guild.id, userId, roleId);
        // A deleted role: forget the grant, there is nothing to take off
        for (const roleId of change.remove.filter(id => !guild.roles.cache.has(id))) dropRow.run(guild.id, userId, roleId);
        const add = change.add.filter(id => guild.roles.cache.has(id) && !blocked.has(id));
        const remove = change.remove.filter(id => guild.roles.cache.has(id) && !blocked.has(id));
        result.skipped += change.add.length - add.length + change.remove.filter(id => blocked.has(id)).length;
        if (!add.length && !remove.length) continue;
        const member = await guild.members.fetch(userId).catch(() => null);
        if (!member) {
            // Left the server: nothing to give, and their roles went with them
            for (const roleId of remove) dropRow.run(guild.id, userId, roleId);
            continue;
        }
        for (const roleId of add) {
            if (roleProblem(guild, guild.roles.cache.get(roleId))) { result.skipped++; continue; }
            if (member.roles.cache.has(roleId)) {
                grantRow.run(guild.id, userId, roleId, 1);
                continue;
            }
            const ok = await member.roles.add(roleId, REASON).then(() => true).catch(() => false);
            if (ok) { grantRow.run(guild.id, userId, roleId, 0); result.added++; } else result.skipped++;
        }
        for (const roleId of remove) {
            const role = guild.roles.cache.get(roleId);
            if (!role) { dropRow.run(guild.id, userId, roleId); continue; }
            if (roleProblem(guild, role)) { result.skipped++; continue; }
            const ok = !member.roles.cache.has(roleId)
                || await member.roles.remove(roleId, REASON).then(() => true).catch(() => false);
            if (ok) { dropRow.run(guild.id, userId, roleId); result.removed++; } else result.skipped++;
        }
    }
    return result;
}

/** Takes a deleted rule's role back from the members Pomo gave it to. Returns how many lost it. */
async function takeBackRole(guild, roleId, userIds) {
    const role = guild.roles.cache.get(roleId);
    if (!role || roleProblem(guild, role)) return 0;
    let removed = 0;
    for (const userId of userIds) {
        const member = await guild.members.fetch(userId).catch(() => null);
        if (member?.roles.cache.has(roleId) && await member.roles.remove(roleId, REASON).then(() => true).catch(() => false)) removed++;
    }
    return removed;
}

let running = false;

/** Every 10 minutes: sync each server that has rules (weekly and day-count roles also expire this way). */
function startFocusRolesJob(client) {
    cron.schedule('*/10 * * * *', async () => {
        if (running) return;
        running = true;
        try {
            const guildIds = db.prepare('SELECT DISTINCT guild_id FROM focus_roles').all().map(r => r.guild_id);
            for (const guildId of guildIds) {
                const guild = client.guilds.cache.get(guildId);
                if (!guild) continue;
                const out = await syncGuild(guild).catch(err => {
                    console.error(`[FOCUS_ROLES] Sync failed for ${guildId}:`, err.message);
                    return null;
                });
                if (out && (out.added || out.removed)) {
                    console.log(`[FOCUS_ROLES] ${guildId}: +${out.added} -${out.removed}${out.skipped ? ` (${out.skipped} skipped)` : ''}`);
                }
            }
        } finally {
            running = false;
        }
    }, { timezone: 'UTC' });
    console.log('[FOCUS_ROLES] Sync job started.');
}

module.exports = {
    METRICS,
    MAX_RULES,
    listRules,
    saveRule,
    deleteRule,
    memberStats,
    qualifies,
    planChanges,
    roleProblem,
    syncGuild,
    takeBackRole,
    startFocusRolesJob,
};
