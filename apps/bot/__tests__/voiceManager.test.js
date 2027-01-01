const path = require('path');
const fs = require('fs');
const os = require('os');

const TEST_DB_PATH = path.join(os.tmpdir(), `pomodoro_voice_test_${Date.now()}.db`);
process.env.POMODORO_DB_PATH = TEST_DB_PATH;

const {
    db,
    initDatabase,
    getOrCreateGuildSettings,
    updateGuildSettings,
    createVoiceSession,
    getOrCreateUser,
    createSession,
} = require('../utils/database');
const {
    finishVoiceSession,
    getOverlappingTimerMinutes,
    reportStudyRoomFailure,
} = require('../utils/voiceManager');

beforeAll(() => {
    initDatabase();
});

afterAll(() => {
    try {
        db.close();
        if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
    } catch (_) {}
    delete process.env.POMODORO_DB_PATH;
});

beforeEach(() => {
    db.exec(`
        DELETE FROM user_achievements;
        DELETE FROM user_pets;
        DELETE FROM inventory;
        DELETE FROM guild_quest_claims;
        DELETE FROM guild_quest_contributions;
        DELETE FROM guild_quests;
        DELETE FROM activity_rewards;
        DELETE FROM user_onboarding;
        DELETE FROM settings;
        DELETE FROM voice_sessions;
        DELETE FROM study_sessions;
        DELETE FROM guild_settings;
        DELETE FROM users;
    `);

    getOrCreateGuildSettings('guild_voice');
    updateGuildSettings('guild_voice', {
        guild_name: 'Voice Test Guild',
        voice_tracking_enabled: 1,
        voice_target_id: 'voice_channel',
        voice_target_type: 'channel',
        voice_rewards_enabled: 1,
        voice_min_minutes: 10,
        voice_daily_reward_cap: 240,
    });
});

function createBackdatedVoiceSession(userId, startedAt) {
    const session = createVoiceSession(userId, 'guild_voice', 'voice_channel');
    db.prepare(`
        UPDATE voice_sessions
        SET started_at = ?, last_seen_at = ?
        WHERE id = ?
    `).run(startedAt, startedAt, session.id);
    return session;
}

describe('voice focus tracking', () => {
    test('discards sessions below the configured minimum', async () => {
        createBackdatedVoiceSession('voice_short', '2026-06-06 10:00:00');

        const result = await finishVoiceSession({}, 'voice_short', 'guild_voice', {
            endedAt: '2026-06-06 10:09:00',
            notify: false,
        });

        const stored = db.prepare('SELECT * FROM voice_sessions WHERE user_id = ?').get('voice_short');
        const user = getOrCreateUser('voice_short');

        expect(result.discarded).toBe(true);
        expect(stored.status).toBe('discarded');
        expect(stored.credited_minutes).toBe(0);
        expect(user.total_focus_minutes).toBe(0);
        expect(user.water).toBe(0);
    });

    test('awards only complete 25-minute reward blocks', async () => {
        createBackdatedVoiceSession('voice_reward', '2026-06-06 10:00:00');

        const result = await finishVoiceSession({}, 'voice_reward', 'guild_voice', {
            endedAt: '2026-06-06 10:50:00',
            notify: false,
        });

        const user = getOrCreateUser('voice_reward');
        const stored = db.prepare('SELECT * FROM voice_sessions WHERE user_id = ?').get('voice_reward');

        expect(result.creditedMinutes).toBe(50);
        expect(result.rewardedMinutes).toBe(50);
        expect(result.water).toBe(2);
        expect(result.xp).toBe(20);
        expect(stored.status).toBe('completed');
        expect(user.total_focus_minutes).toBe(50);
        expect(user.total_sessions).toBe(1);
        expect(user.water).toBe(2);
        expect(user.xp).toBe(20);
    });

    describe('summary DMs (/voice dms)', () => {
        function fakeClient() {
            const send = jest.fn().mockResolvedValue({});
            const client = {
                users: {
                    fetch: jest.fn().mockResolvedValue({ send }),
                    createDM: jest.fn().mockResolvedValue({ send }),
                },
            };
            return { client, send };
        }

        test('regulars see the Pro trial on the summary, at most once a week, only while sales are open', async () => {
            const finish = async (user, day) => {
                createBackdatedVoiceSession(user, `2026-06-${day} 10:00:00`);
                const { client, send } = fakeClient();
                await finishVoiceSession(client, user, 'guild_voice', { endedAt: `2026-06-${day} 10:50:00` });
                const summary = send.mock.calls[0][0];
                return {
                    text: summary.embeds[0].data.description,
                    ids: summary.components[0].components.map(c => c.data.custom_id),
                };
            };
            process.env.PRO_SALES_OPEN = 'true';
            try {
                expect((await finish('voice_trial', '10')).ids).not.toContain('pro_trial_start');
                expect((await finish('voice_trial', '11')).ids).not.toContain('pro_trial_start');
                const third = await finish('voice_trial', '12');
                expect(third.ids).toContain('pro_trial_start');
                expect(third.text).toContain('Pomo Pro free for 7 days');
                // Shown this week already
                expect((await finish('voice_trial', '13')).ids).not.toContain('pro_trial_start');

                delete process.env.PRO_SALES_OPEN;
                await finish('voice_closed', '14');
                await finish('voice_closed', '15');
                expect((await finish('voice_closed', '16')).ids).not.toContain('pro_trial_start');
            } finally {
                delete process.env.PRO_SALES_OPEN;
            }
        });

        test('members get a summary DM by default', async () => {
            createBackdatedVoiceSession('voice_dm_on', '2026-06-06 10:00:00');
            const { client, send } = fakeClient();

            await finishVoiceSession(client, 'voice_dm_on', 'guild_voice', { endedAt: '2026-06-06 10:50:00' });

            expect(send).toHaveBeenCalled();
        });

        test('the summary shows the streak, explains water once, and offers next steps', async () => {
            createBackdatedVoiceSession('voice_dm_new', '2026-06-06 10:00:00');
            const first = fakeClient();
            await finishVoiceSession(first.client, 'voice_dm_new', 'guild_voice', { endedAt: '2026-06-06 10:50:00' });

            const summary = first.send.mock.calls[0][0];
            expect(summary.embeds[0].data.description).toContain('-day streak');
            expect(summary.embeds[0].data.description).toContain('New to Pomo');
            // A first-week user: the reminder leads the row (utils/nextSteps.js)
            expect(summary.components[0].components.map(c => c.data.custom_id)).toEqual(['next_remind', 'next_garden']);

            createBackdatedVoiceSession('voice_dm_new', '2026-06-07 10:00:00');
            const second = fakeClient();
            await finishVoiceSession(second.client, 'voice_dm_new', 'guild_voice', { endedAt: '2026-06-07 10:50:00' });
            expect(second.send.mock.calls[0][0].embeds[0].data.description).not.toContain('New to Pomo');
        });

        test('a session without water says why: an unfinished 25-minute block, or rewards turned off', async () => {
            createBackdatedVoiceSession('voice_block', '2026-06-06 10:00:00');
            const short = fakeClient();
            await finishVoiceSession(short.client, 'voice_block', 'guild_voice', { endedAt: '2026-06-06 10:15:00' });
            const blockText = short.send.mock.calls[0][0].embeds[0].data.description;
            expect(blockText).toContain('25-minute');
            expect(blockText).toContain('stay 10 min longer');

            updateGuildSettings('guild_voice', { voice_rewards_enabled: 0 });
            createBackdatedVoiceSession('voice_off', '2026-06-06 10:00:00');
            const off = fakeClient();
            await finishVoiceSession(off.client, 'voice_off', 'guild_voice', { endedAt: '2026-06-06 10:50:00' });
            expect(off.send.mock.calls[0][0].embeds[0].data.description).toContain('turned off water rewards');
        });

        test('a first visit below the minimum gets one hint, never again', async () => {
            createBackdatedVoiceSession('voice_short_new', '2026-06-06 10:00:00');
            const first = fakeClient();
            const result = await finishVoiceSession(first.client, 'voice_short_new', 'guild_voice', { endedAt: '2026-06-06 10:06:00' });

            expect(result.discarded).toBe(true);
            expect(first.send).toHaveBeenCalledTimes(1);
            expect(first.send.mock.calls[0][0]).toContain('10 minutes');

            createBackdatedVoiceSession('voice_short_new', '2026-06-07 10:00:00');
            const again = fakeClient();
            await finishVoiceSession(again.client, 'voice_short_new', 'guild_voice', { endedAt: '2026-06-07 10:06:00' });
            expect(again.send).not.toHaveBeenCalled();
        });

        test('no hint for people passing through or people who already use Pomo', async () => {
            createBackdatedVoiceSession('voice_pass_by', '2026-06-06 10:00:00');
            const passing = fakeClient();
            await finishVoiceSession(passing.client, 'voice_pass_by', 'guild_voice', { endedAt: '2026-06-06 10:01:00' });
            expect(passing.send).not.toHaveBeenCalled();

            createBackdatedVoiceSession('voice_regular', '2026-06-06 10:00:00');
            await finishVoiceSession({}, 'voice_regular', 'guild_voice', { endedAt: '2026-06-06 10:50:00', notify: false });
            createBackdatedVoiceSession('voice_regular', '2026-06-07 10:00:00');
            const regular = fakeClient();
            await finishVoiceSession(regular.client, 'voice_regular', 'guild_voice', { endedAt: '2026-06-07 10:06:00' });
            expect(regular.send).not.toHaveBeenCalled();
        });

        test('no DMs at all when the server turned them off, but the time still counts', async () => {
            updateGuildSettings('guild_voice', { voice_summary_dm: 0 });
            createBackdatedVoiceSession('voice_dm_off', '2026-06-06 10:00:00');
            const { client, send } = fakeClient();

            const result = await finishVoiceSession(client, 'voice_dm_off', 'guild_voice', { endedAt: '2026-06-06 10:50:00' });

            expect(send).not.toHaveBeenCalled();
            expect(client.users.createDM).not.toHaveBeenCalled();
            expect(result.creditedMinutes).toBe(50);
            expect(getOrCreateUser('voice_dm_off').water).toBe(2);
        });
    });

    test('subtracts overlapping solo timer minutes to prevent double rewards', async () => {
        getOrCreateUser('voice_overlap');
        const studyId = createSession(
            'voice_overlap',
            'guild_voice',
            'text_channel',
            'message',
            25,
            'Overlapping Study',
        );
        db.prepare(`
            UPDATE study_sessions
            SET started_at = '2026-06-06 10:10:00',
                ends_at = '2026-06-06 10:35:00',
                completed = 1
            WHERE id = ?
        `).run(studyId);

        expect(getOverlappingTimerMinutes(
            'voice_overlap',
            '2026-06-06 10:00:00',
            '2026-06-06 11:00:00',
        )).toBe(25);

        createBackdatedVoiceSession('voice_overlap', '2026-06-06 10:00:00');
        const result = await finishVoiceSession({}, 'voice_overlap', 'guild_voice', {
            endedAt: '2026-06-06 11:00:00',
            notify: false,
        });

        expect(result.totalMinutes).toBe(60);
        expect(result.overlapMinutes).toBe(25);
        expect(result.creditedMinutes).toBe(35);
        expect(result.rewardedMinutes).toBe(25);
        expect(result.water).toBe(1);
        expect(result.xp).toBe(10);
    });
});

describe('study room permission failures', () => {
    test('DM the member once per hour and log once per guild instead of on every join', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const guild = { id: 'perm_guild', name: 'Study Hall' };
        const member = { id: 'perm_member', send: jest.fn().mockResolvedValue({}) };
        const err = Object.assign(new Error('Missing Permissions'), { code: 50013 });

        await reportStudyRoomFailure(guild, member, err);
        await reportStudyRoomFailure(guild, member, err);
        await reportStudyRoomFailure(guild, member, err);

        expect(member.send).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    test('other errors are logged but do not DM the member', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const member = { id: 'other_member', send: jest.fn() };

        await reportStudyRoomFailure({ id: 'other_guild', name: 'X' }, member, new Error('Unknown Channel'));

        expect(member.send).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });
});

describe('dynamic study rooms', () => {
    const { ChannelType, PermissionFlagsBits } = require('discord.js');
    const { isBotStudyRoom } = require('../utils/voiceManager');
    const { db: database } = require('../utils/database');
    const BOT = 'room_bot';
    const settings = { studyroom_category_id: 'room_cat', studyroom_trigger_id: 'room_trigger' };
    const allow = perms => ({ has: p => perms.includes(p) });
    const channel = (id, name, overwrites) => {
        const cache = new Map(overwrites.map(o => [o.id, o]));
        cache.some = fn => [...cache.values()].some(fn);
        return { id, name, type: ChannelType.GuildVoice, parentId: 'room_cat', guildId: 'room_guild', permissionOverwrites: { cache } };
    };
    const botOverwrite = { id: BOT, type: 1, allow: allow([PermissionFlagsBits.ManageChannels]) };

    test('an admin channel moved into the category and synced to it is never taken for a room', () => {
        // It inherited the category's overwrites, the bot's among them
        const moved = channel('room_admin', 'Silent Study', [botOverwrite, { id: 'room_guild', type: 0, allow: allow([]) }]);
        expect(isBotStudyRoom(moved, settings, BOT)).toBe(false);
        const redDot = channel('room_admin2', "🔴 Staff's Room", [botOverwrite]);
        expect(isBotStudyRoom(redDot, settings, BOT)).toBe(false);
    });

    test('rooms Pomo made before they were recorded are still cleaned up', () => {
        const legacy = channel('room_legacy', "🔴 ana's Room", [
            botOverwrite,
            { id: 'room_owner', type: 1, allow: allow([PermissionFlagsBits.ManageChannels]) },
        ]);
        expect(isBotStudyRoom(legacy, settings, BOT)).toBe(true);
    });

    test('a recorded room counts whatever its name; the trigger never does', () => {
        database.prepare("INSERT OR IGNORE INTO study_rooms (channel_id, guild_id, owner_id) VALUES ('room_rec', 'room_guild', 'room_owner')").run();
        expect(isBotStudyRoom(channel('room_rec', 'Renamed by owner', []), settings, BOT)).toBe(true);
        expect(isBotStudyRoom(channel('room_trigger', '➕ Create room', [botOverwrite]), settings, BOT)).toBe(false);
    });
});
