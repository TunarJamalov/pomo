/**
 * What to do after a focus session. The session-complete card gets three
 * buttons: start the same session again, open the garden, and "Remind me
 * tomorrow", an opt-in that sends one DM before the streak resets if the user
 * hasn't studied again. Reminders go only to users who pressed the button.
 */
const cron = require('node-cron');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { db, getOrCreateSettings, markOnboardingTipShown, recordOnboardingEvent } = require('./database');
const { t, getInteractionLanguage, getUserLanguage } = require('./i18n');
const { getUserInstallUrl } = require('./invite');

const AGAIN_PREFIX = 'next_again_';
const FIRST_WEEK_MS = 7 * 24 * 3600 * 1000;

/**
 * Buttons for the session-complete card; the reminder button hides once it is on.
 * Voice summaries pass { again: false }: there is no timer to start again.
 */
function buildNextStepsRow(session, language, { again = true } = {}) {
    const row = new ActionRowBuilder();
    if (again) {
        row.addComponents(new ButtonBuilder()
            .setCustomId(`${AGAIN_PREFIX}${session.id}`)
            .setStyle(ButtonStyle.Primary)
            .setEmoji('▶️')
            .setLabel(t(language, 'nextAgainButton', { minutes: session.duration })));
    }
    row.addComponents(
        new ButtonBuilder()
            .setCustomId('next_garden')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🌱')
            .setLabel(t(language, 'nextGardenButton')),
    );
    if (!getOrCreateSettings(session.user_id).comeback_reminder) {
        // A second day is what keeps new users (D30 13% after one active day, 29% after two),
        // so in their first week the reminder leads the row
        const fresh = isFirstWeek(session.user_id);
        const remind = new ButtonBuilder()
            .setCustomId('next_remind')
            .setStyle(fresh ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setEmoji(fresh ? '🔥' : '🔔')
            .setLabel(t(language, fresh ? 'nextRemindNewButton' : 'nextRemindButton'));
        if (fresh) row.setComponents(remind, ...row.components);
        else row.addComponents(remind);
    }
    return row;
}

/** Did this user first use Pomo less than 7 days ago? */
function isFirstWeek(userId, now = new Date()) {
    const row = db.prepare('SELECT created_at FROM users WHERE discord_id = ?').get(userId);
    if (!row?.created_at) return false;
    return now - new Date(`${row.created_at.replace(' ', 'T')}Z`) < FIRST_WEEK_MS;
}

/** Was this session started by pressing Start in the Discord Activity? */
function startedFromActivity(session) {
    return Boolean(db.prepare(`
        SELECT 1 FROM activity_commands
        WHERE user_id = ? AND type = 'study' AND status = 'processed'
          AND created_at BETWEEN datetime(?, '-5 minutes') AND datetime(?, '+1 minute')
        LIMIT 1
    `).get(session.user_id, session.started_at, session.started_at));
}

/**
 * When Pomo isn't in the server, an Activity timer runs in the user's DMs and
 * those users rarely come back, while user-install users do. Their first such
 * finished timer gets a one-time "add Pomo to your account" line and link.
 * Returns { line, button } or null.
 */
function takeActivityInstallOffer(session, language, clientId) {
    if (session.guild_id || !session.started_at || !startedFromActivity(session)) return null;
    if (!markOnboardingTipShown(session.user_id, 'activity_install')) return null;
    return {
        line: t(language, 'activityInstallTip'),
        button: new ButtonBuilder()
            .setStyle(ButtonStyle.Link)
            .setURL(getUserInstallUrl(clientId))
            .setEmoji('➕')
            .setLabel(t(language, 'activityInstallButton')),
    };
}

function setComebackReminder(userId, enabled) {
    getOrCreateSettings(userId);
    db.prepare('UPDATE settings SET comeback_reminder = ? WHERE user_id = ?').run(enabled ? 1 : 0, userId);
}

async function handleNextStepButton(interaction) {
    const language = getInteractionLanguage(interaction);
    const userId = interaction.user.id;
    const { customId } = interaction;

    if (customId.startsWith(AGAIN_PREFIX)) {
        const sessionId = Number(customId.slice(AGAIN_PREFIX.length));
        const session = db.prepare('SELECT user_id, duration, title, subject FROM study_sessions WHERE id = ?').get(sessionId);
        if (!session || session.user_id !== userId) {
            return interaction.reply({ content: t(language, 'nextAgainNotYours'), flags: 64 });
        }
        return require('../commands/study').startStudySession(interaction, {
            minutes: session.duration,
            title: session.title,
            subject: session.subject,
        });
    }

    if (customId === 'next_garden') {
        return require('../commands/garden').sendGardenView(interaction, userId, false, language);
    }

    if (customId === 'next_remind') {
        setComebackReminder(userId, true);
        return interaction.reply({ content: t(language, 'nextRemindOnBody'), flags: 64 });
    }

    if (customId === 'next_remind_off') {
        setComebackReminder(userId, false);
        // Also rules out the one first-week reminder sent without opting in
        markOnboardingTipShown(userId, 'comeback_off');
        return interaction.reply({ content: t(language, 'nextRemindOffBody') });
    }
    return null;
}

/**
 * Users to remind now: last session at least 20 hours ago, today (UTC) is the
 * day after it, so the streak is still alive but ends tonight, and not reminded
 * since that session. Opted-in users get this after every session. Users in
 * their first week get it once without opting in (auto), unless they turned
 * notifications or the reminder off. Marks them as reminded.
 * Returns [{ userId, streak, auto }].
 */
function takeDueComebackReminders(nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ')) {
    return db.transaction(() => {
        const rows = db.prepare(`
            SELECT u.discord_id AS userId, u.streak, (COALESCE(s.comeback_reminder, 0) = 0) AS auto
            FROM users u JOIN settings s ON s.user_id = u.discord_id
            WHERE u.last_session_at IS NOT NULL
              AND u.last_session_at <= datetime(?, '-20 hours')
              AND date(?) = date(u.last_session_at, '+1 day')
              AND (s.comeback_reminded_at IS NULL OR s.comeback_reminded_at < u.last_session_at)
              AND (
                  s.comeback_reminder = 1
                  OR (
                      u.created_at > datetime(?, '-7 days') AND u.created_at <= ?
                      AND COALESCE(s.reminders_enabled, 1) = 1
                      AND NOT EXISTS (
                          SELECT 1 FROM user_onboarding o
                          WHERE o.user_id = u.discord_id AND o.tip_key IN ('comeback_auto', 'comeback_off')
                      )
                  )
              )
        `).all(nowIso, nowIso, nowIso, nowIso);
        const mark = db.prepare('UPDATE settings SET comeback_reminded_at = ? WHERE user_id = ?');
        for (const row of rows) {
            mark.run(nowIso, row.userId);
            if (row.auto) markOnboardingTipShown(row.userId, 'comeback_auto');
        }
        return rows.map(row => ({ ...row, auto: Boolean(row.auto) }));
    })();
}

function startComebackReminderJob(client) {
    cron.schedule('*/15 * * * *', async () => {
        try {
            const due = takeDueComebackReminders();
            for (const { userId, streak, auto } of due) {
                const language = getUserLanguage(userId);
                const endOfDay = new Date();
                endOfDay.setUTCHours(24, 0, 0, 0);
                const row = new ActionRowBuilder();
                // The first-week reminder came without opting in: offer to keep them
                if (auto) {
                    row.addComponents(new ButtonBuilder()
                        .setCustomId('next_remind')
                        .setStyle(ButtonStyle.Success)
                        .setEmoji('🔔')
                        .setLabel(t(language, 'comebackKeepButton')));
                }
                row.addComponents(new ButtonBuilder()
                    .setCustomId('next_remind_off')
                    .setStyle(ButtonStyle.Secondary)
                    .setLabel(t(language, 'comebackReminderOffButton')));
                const sent = await client.users.fetch(userId)
                    .then(user => user.send({
                        content: t(language, 'comebackReminderDm', {
                            streak: Math.max(1, streak || 1),
                            next: Math.max(1, streak || 1) + 1,
                            ends: `<t:${Math.floor(endOfDay.getTime() / 1000)}:R>`,
                        }),
                        components: [row],
                    }))
                    .then(() => true)
                    .catch(() => false);
                // Measured later: did they study again after the reminder? (onboarding_events)
                recordOnboardingEvent(null, userId, 'comeback', `${auto ? 'auto' : 'optin'}_${sent ? 'sent' : 'failed'}`);
                // One DM at a time, so a batch can't burst
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
            if (due.length) console.log(`[NEXT] Comeback reminders sent to ${due.length} users.`);
        } catch (err) {
            console.error('[NEXT] Comeback reminder job error:', err.message);
        }
    }, { timezone: 'UTC' });
    console.log('[NEXT] Comeback reminder job started.');
}

module.exports = {
    buildNextStepsRow,
    handleNextStepButton,
    takeActivityInstallOffer,
    setComebackReminder,
    takeDueComebackReminders,
    startComebackReminderJob,
};
