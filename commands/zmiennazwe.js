const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const listagangow = require('./listagangow');
const listaorganizacji = require('./listaorganizacji');
const kolory = require('./kolory');

const AUTHORIZED_ROLE_IDS = [
  '1537461404032958474',
  '1542655009626390729',
  '1517965039670132796',
  '1465810885489725533',
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('zmiennazwe')
    .setDescription('Zmień nazwę roli gangu lub organizacji.')
    .addRoleOption(option =>
      option
        .setName('ranga')
        .setDescription('Ranga gangu lub organizacji')
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName('nowa_nazwa')
        .setDescription('Nowa nazwa rangi')
        .setRequired(true)
    ),

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    const hasPermission = AUTHORIZED_ROLE_IDS.some(roleId =>
      interaction.member.roles.cache.has(roleId)
    );

    if (!hasPermission) {
      await interaction.editReply('❌ Nie masz uprawnień do tej komendy.');
      return;
    }

    const role = interaction.options.getRole('ranga', true);
    const newName = interaction.options.getString('nowa_nazwa', true).trim();

    if (!newName || newName.length > 100) {
      await interaction.editReply('❌ Nowa nazwa musi mieć od 1 do 100 znaków.');
      return;
    }

    if (role.name === newName) {
      await interaction.editReply('❌ Ta ranga już ma taką nazwę.');
      return;
    }

    const me = interaction.guild.members.me;
    if (
      !me?.permissions.has(PermissionFlagsBits.ManageRoles) ||
      role.managed ||
      me.roles.highest.position <= role.position
    ) {
      await interaction.editReply('❌ Bot nie może zmienić nazwy tej roli. Sprawdź hierarchię roli bota.');
      return;
    }

    const oldName = role.name;
    const oldColor = role.color;
    const isGang = listagangow.isTrackedRole(role.id);
    const isOrganization = await kolory
      .hasEntry(interaction.client, 'organization', oldName)
      .catch(() => false);

    if (!isGang && !isOrganization) {
      await interaction.editReply('❌ Ta ranga nie jest przypisana do żadnego gangu ani organizacji.');
      return;
    }

    try {
      await role.setName(newName, 'Nazwa ekipy zmieniona przez ' + interaction.user.tag);

      const oldRoleSnapshot = {
        name: oldName,
        color: oldColor,
      };

      if (isGang) {
        await kolory.syncRole(interaction.client, 'gang', oldRoleSnapshot, role).catch(error =>
          console.error('Nie udało się zsynchronizować koloru gangu po zmianie nazwy:', error)
        );

        await listagangow.updateGangList(interaction.client).catch(error =>
          console.error('Nie udało się odświeżyć listy gangów po zmianie nazwy:', error)
        );
      }

      if (isOrganization) {
        await kolory.syncRole(interaction.client, 'organization', oldRoleSnapshot, role).catch(error =>
          console.error('Nie udało się zsynchronizować koloru organizacji po zmianie nazwy:', error)
        );

        await listaorganizacji.registerOrganization(interaction.client, role).catch(error =>
          console.error('Nie udało się odświeżyć listy organizacji po zmianie nazwy:', error)
        );
      }

      await interaction.editReply(
        '✅ Zmieniono nazwę **' + oldName + '** na **' + role.name + '** i odświeżono wszystkie powiązane panele bota.'
      );
    } catch (error) {
      console.error('Błąd /zmiennazwe:', error);
      await interaction.editReply('❌ Nie udało się zmienić nazwy tej rangi.');
    }
  },
};
