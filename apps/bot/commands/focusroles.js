/**
 * /focusroles - give roles automatically for focus in this server (utils/focusRoles.js).
 * Admin command (Manage Roles); replies are ephemeral.
 */
const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const focusRoles = require('../utils/focusRoles');
const { Colors } = require('../utils/constants');
const { errorEmbed, successEmbed } = require('../utils/embeds');

const TYPE_CHOICES = [
    { name: 'All-time focus hours', value: 'hours_total' },
    { name: 'Focus hours in the last 7 days', value: 'hours_7d' },
    { name: 'Days studied in the last 7 days', value: 'days_7d' },
    { name: 'Days studied in the last 30 days', value: 'days_30d' },
];

const PROBLEMS = {
    everyone: () => 'Pick a role other than @everyone.',
    managed: () => 'That role belongs to a bot or an integration, so it can\'t be given out.',
    no_permission: () => 'Pomo needs the **Manage Roles** permission. Turn it on for Pomo\'s role in **Server Settings → Roles**.',
    too_high: role => `Pomo can only give roles **below** its own. In **Server Settings → Roles**, drag Pomo's role above ${role}.`,
};

const SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const lastManualSync = new Map();

const describeRule = rule => `**${rule.threshold}+ ${focusRoles.METRICS[rule.metric].label}**`;

/** A big server can take minutes to update; answer after 20 s and let the sync finish on its own. */
function syncWithin(guild, ms = 20000) {
    const sync = focusRoles.syncGuild(guild)
        .then(out => ({ done: true, out }))
        .catch(err => {
            console.error(`[FOCUS_ROLES] Sync failed for ${guild.id}:`, err.message);
            return { done: true, out: { added: 0, removed: 0, skipped: 0 } };
        });
    return Promise.race([sync, new Promise(resolve => setTimeout(() => resolve({ done: false }), ms))]);
}

const STILL_RUNNING = 'Pomo is still updating members; check `/focusroles list` in a few minutes.';

module.exports = {
    cooldown: 3,
    data: new SlashCommandBuilder()
        .setName('focusroles')
        .setDescription('Give roles automatically for focus hours and study consistency')
        .setDMPermission(false)
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addSubcommand(sub => sub
            .setName('add')
            .setDescription('Give a role to members who reach a focus goal in this server')
            .addRoleOption(opt => opt.setName('role').setDescription('Role to give').setRequired(true))
            .addStringOption(opt => opt
                .setName('type')
                .setDescription('What members have to reach')
                .setRequired(true)
                .addChoices(...TYPE_CHOICES))
            .addIntegerOption(opt => opt
                .setName('amount')
                .setDescription('Hours or days needed (days: up to 7 or 30)')
                .setRequired(true)
                .setMinValue(1)
                .setMaxValue(100000)))
        .addSubcommand(sub => sub
            .setName('remove')
            .setDescription('Stop giving a focus role and take it back from members')
            .addRoleOption(opt => opt.setName('role').setDescription('Focus role to remove').setRequired(true)))
        .addSubcommand(sub => sub
            .setName('list')
            .setDescription('Show this server\'s focus roles'))
        .addSubcommand(sub => sub
            .setName('sync')
            .setDescription('Update everyone\'s focus roles now')),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) {
            return interaction.reply({
                embeds: [errorEmbed('Missing Permission', 'You need the **Manage Roles** permission to set up focus roles.')],
                flags: 64,
            });
        }
        const sub = interaction.options.getSubcommand();
        if (sub === 'add') return handleAdd(interaction);
        if (sub === 'remove') return handleRemove(interaction);
        if (sub === 'sync') return handleSync(interaction);
        return handleList(interaction);
    },
};

async function handleAdd(interaction) {
    const { guild } = interaction;
    const role = guild.roles.cache.get(interaction.options.getRole('role').id);
    const metric = interaction.options.getString('type');
    const amount = interaction.options.getInteger('amount');

    const problem = focusRoles.roleProblem(guild, role);
    if (problem) {
        return interaction.reply({ embeds: [errorEmbed('Can\'t use that role', PROBLEMS[problem](role))], flags: 64 });
    }
    const max = focusRoles.METRICS[metric].max;
    if (amount > max) {
        return interaction.reply({
            embeds: [errorEmbed('Amount too high', `For **${focusRoles.METRICS[metric].label}** choose 1 to ${max}.`)],
            flags: 64,
        });
    }
    const saved = focusRoles.saveRule(guild.id, role.id, metric, amount, interaction.user.id);
    if (!saved.ok) {
        const text = saved.reason === 'limit'
            ? `A server can have up to ${focusRoles.MAX_RULES} focus roles. Remove one with \`/focusroles remove\` first.`
            : 'That focus role could not be saved.';
        return interaction.reply({ embeds: [errorEmbed('Not saved', text)], flags: 64 });
    }

    await interaction.deferReply({ flags: 64 });
    const { done, out } = await syncWithin(guild);
    const keeps = metric === 'hours_total'
        ? 'All-time hours only grow, so members keep it.'
        : 'Members who drop below lose it again, so it always shows who is active right now.';
    const given = done ? `Given to **${out.added}** member${out.added === 1 ? '' : 's'} just now.` : STILL_RUNNING;
    return interaction.editReply({
        embeds: [successEmbed(
            saved.updated ? 'Focus role updated' : 'Focus role added',
            `${role} now goes to members with ${describeRule({ metric, threshold: amount })} in this server.\n\n` +
            `${given} Pomo checks every 10 minutes. ${keeps}\n\n` +
            'Focus counts the same way as the server leaderboard: `/study`, `/pomodoro`, team sessions and tracked voice channels.',
        )],
    });
}

async function handleRemove(interaction) {
    const { guild } = interaction;
    const role = interaction.options.getRole('role');
    const holders = focusRoles.deleteRule(guild.id, role.id);
    if (!holders) {
        return interaction.reply({ embeds: [errorEmbed('Not a focus role', `${role} isn't one of this server's focus roles.`)], flags: 64 });
    }
    await interaction.deferReply({ flags: 64 });
    const removed = await focusRoles.takeBackRole(guild, role.id, holders);
    return interaction.editReply({
        embeds: [successEmbed('Focus role removed', `Pomo no longer gives ${role} and took it back from **${removed}** member${removed === 1 ? '' : 's'}.`)],
    });
}

async function handleList(interaction) {
    const { guild } = interaction;
    const rules = focusRoles.listRules(guild.id);
    if (!rules.length) {
        return interaction.reply({
            embeds: [new EmbedBuilder()
                .setColor(Colors.INFO)
                .setTitle('Focus roles')
                .setDescription(
                    'No focus roles yet. Give roles for focus done in this server, for example:\n' +
                    '`/focusroles add role:@Scholar type:All-time focus hours amount:100`\n' +
                    '`/focusroles add role:@Grinder type:Focus hours in the last 7 days amount:10`\n' +
                    '`/focusroles add role:@Consistent type:Days studied in the last 7 days amount:5`',
                )],
            flags: 64,
        });
    }
    const counts = new Map(require('../utils/database').db.prepare(`
        SELECT role_id, COUNT(*) AS n FROM focus_role_grants WHERE guild_id = ? GROUP BY role_id
    `).all(guild.id).map(r => [r.role_id, r.n]));
    const lines = rules.map(rule => {
        const problem = focusRoles.roleProblem(guild, guild.roles.cache.get(rule.role_id));
        const warning = problem ? `\n  ⚠️ ${PROBLEMS[problem](`<@&${rule.role_id}>`)}` : '';
        return `<@&${rule.role_id}>: ${describeRule(rule)} · ${counts.get(rule.role_id) || 0} members${warning}`;
    });
    return interaction.reply({
        embeds: [new EmbedBuilder()
            .setColor(Colors.INFO)
            .setTitle('Focus roles')
            .setDescription(lines.join('\n'))
            .setFooter({ text: 'Counts focus in this server: /study, /pomodoro, team sessions and tracked voice. Updated every 10 minutes.' })],
        flags: 64,
    });
}

async function handleSync(interaction) {
    const { guild } = interaction;
    if (!focusRoles.listRules(guild.id).length) {
        return interaction.reply({ embeds: [errorEmbed('No focus roles', 'Add one first with `/focusroles add`.')], flags: 64 });
    }
    const last = lastManualSync.get(guild.id) || 0;
    if (Date.now() - last < SYNC_COOLDOWN_MS) {
        return interaction.reply({
            embeds: [errorEmbed('Just synced', 'Focus roles were updated a moment ago. Pomo also checks every 10 minutes on its own.')],
            flags: 64,
        });
    }
    lastManualSync.set(guild.id, Date.now());
    await interaction.deferReply({ flags: 64 });
    const { done, out } = await syncWithin(guild);
    if (!done) return interaction.editReply({ embeds: [successEmbed('Updating focus roles', STILL_RUNNING)] });
    return interaction.editReply({
        embeds: [successEmbed('Focus roles updated', `Given: **${out.added}** · Taken back: **${out.removed}**` +
            (out.skipped ? `\n⚠️ ${out.skipped} change${out.skipped === 1 ? '' : 's'} skipped: check \`/focusroles list\` for role permission problems.` : ''))],
    });
}
