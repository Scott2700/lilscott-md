// add.js - owner-only: add a number straight into the group the command is sent in
const GROUP_LINK = 'https://chat.whatsapp.com/JZMHOPWaDwB9QrQfL2AslH?s=cl&p=a&iam=2'
const CHANNEL_LINK = 'https://whatsapp.com/channel/0029Vb9eHWbDTkKCl8DSlB3A'

async function addCommand(sock, msg, text) {
  const chat = msg.key.remoteJid
  const reply = (t) => sock.sendMessage(chat, { text: t }, { quoted: msg })
  if (!msg.key.fromMe) return // owner only

  const [cmd, arg] = text.trim().split(/\s+/)
  if (cmd.toLowerCase() !== '.add') return
  const number = (arg || '').replace(/\D/g, '')
  if (!number || number.length < 8 || number.length > 15) {
    return reply('Use: .add <number> (with country code, no + or spaces), sent inside the group.')
  }
  if (!chat.endsWith('@g.us')) {
    return reply('Send .add inside the group you want to add them to.')
  }

  const jid = number + '@s.whatsapp.net'
  try {
    const [res] = await sock.groupParticipantsUpdate(chat, [jid], 'add')
    const status = res?.status
    if (status === '200') {
      await sock.sendMessage(jid, { text:
        `You've been added to the group. Also check out the channel: ${CHANNEL_LINK}` }).catch(() => {})
      return reply(`Added ${number} to the group.`)
    }
    if (status === '403') {
      await sock.sendMessage(jid, { text:
        `Their privacy settings stopped a direct add, so here are the links instead:\n` +
        `Group: ${GROUP_LINK}\nChannel: ${CHANNEL_LINK}` }).catch(() => {})
      return reply(`${number}'s privacy settings blocked a direct add. Sent them both links instead.`)
    }
    if (status === '408') return reply(`No response for ${number} (may not be on WhatsApp, or already in the group).`)
    if (status === '409') return reply(`${number} is already in the group.`)
    return reply(`Could not add ${number} (status ${status}).`)
  } catch (e) {
    console.error(e)
    return reply('Add failed. Make sure the bot is an admin of this group.')
  }
}

module.exports = { addCommand, GROUP_LINK, CHANNEL_LINK }
