// groupconfig.js - stores the target group's JID on disk
const fs = require('fs')
const path = require('path')
const FILE = path.join(__dirname, 'group.json')

function getGroupJid() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')).groupJid || null } catch { return null }
}
function setGroupJid(jid) {
  fs.writeFileSync(FILE, JSON.stringify({ groupJid: jid }))
}

// owner-only, run inside the group once: .setgroup
async function setGroupCommand(sock, msg, text) {
  const chat = msg.key.remoteJid
  const reply = (t) => sock.sendMessage(chat, { text: t }, { quoted: msg })
  if (!msg.key.fromMe) return
  if (text.trim().toLowerCase() !== '.setgroup') return
  if (!chat.endsWith('@g.us')) return reply('Send .setgroup inside the group you want new pairs added to.')
  setGroupJid(chat)
  return reply('Saved. New .pair connections will be added to this group.')
}

module.exports = { getGroupJid, setGroupJid, setGroupCommand }
