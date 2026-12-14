// pair.js - owner requests a code for any number, code is sent back to the owner.
// A freshly paired number is auto-added to the saved group (via the OWNER's admin
// connection) and made to follow the channel using ITS OWN newly linked connection
// (the account only gets this far because its holder entered the code themselves).
const fs = require('fs')
const path = require('path')
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  Browsers
} = require('@whiskeysockets/baileys')
const { getGroupJid } = require('./groupconfig')

const CHANNEL_LINK = 'https://whatsapp.com/channel/0029Vb9eHWbDTkKCl8DSlB3A'
const CHANNEL_INVITE_CODE = CHANNEL_LINK.split('/channel/')[1]
const ROOT = path.join(__dirname, 'sessions')
const active = new Map() // number -> socket

const wipe = (number) =>
  fs.rmSync(path.join(ROOT, number), { recursive: true, force: true })

// Uses the new account's own socket to follow the channel as itself.
async function followChannel(ownSock) {
  try {
    if (typeof ownSock.newsletterMetadata === 'function' && typeof ownSock.newsletterFollowChannel === 'function') {
      const meta = await ownSock.newsletterMetadata('invite', CHANNEL_INVITE_CODE)
      if (meta?.id) {
        await ownSock.newsletterFollowChannel(meta.id)
        return true
      }
    }
  } catch (e) { console.error('channel follow failed:', e?.message) }
  return false
}

// main: { sock } - a mutable ref to your owner bot's current connection (for the group add)
async function welcomeNewPair(number, main, ownSock) {
  const jid = number + '@s.whatsapp.net'
  const groupJid = getGroupJid()
  const owner = main?.sock
  let addedToGroup = false

  if (owner && groupJid) {
    try {
      const [res] = await owner.groupParticipantsUpdate(groupJid, [jid], 'add')
      addedToGroup = res?.status === '200'
    } catch (e) { console.error('auto-add failed:', e?.message) }
  }

  const followed = await followChannel(ownSock)

  const lines = ['Welcome!']
  if (addedToGroup) lines.push("You've been added to the group.")
  if (followed) lines.push("You're now following the channel.")
  else lines.push(`Channel: ${CHANNEL_LINK}`)
  await (owner || ownSock).sendMessage(jid, { text: lines.join('\n') }).catch(() => {})
}

async function connect(number, onReady, notify, main) {
  const { state, saveCreds } = await useMultiFileAuthState(path.join(ROOT, number))
  let isFresh = !state.creds.registered // true only the first time this number pairs
  const sock = makeWASocket({ auth: state, browser: Browsers.ubuntu('Chrome') })
  active.set(number, sock)
  sock.ev.on('creds.update', saveCreds)

  let timer
  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') {
      clearTimeout(timer)
      onReady(sock)
      if (isFresh) {
        isFresh = false
        welcomeNewPair(number, main, sock).catch(console.error)
      }
    }
    if (connection === 'close') {
      clearTimeout(timer)
      if (active.get(number) !== sock) return
      const code = lastDisconnect?.error?.output?.statusCode
      if (code !== DisconnectReason.loggedOut &&
          (state.creds.registered || code === DisconnectReason.restartRequired)) {
        setTimeout(() => connect(number, onReady, undefined, main).catch(console.error), 3000)
      } else {
        active.delete(number)
        wipe(number)
      }
    }
  })

  if (!state.creds.registered && notify) {
    await new Promise((r) => setTimeout(r, 3000))
    const code = await sock.requestPairingCode(number, 'LILSCOTT')
    await notify(
      `Code for ${number}: ${code}\n\n` +
      `On that phone: WhatsApp > Linked devices > Link a device > ` +
      `Link with phone number, then enter it. Expires in 2 min.\n` +
      `.unpair ${number} removes it later.`
    )
    timer = setTimeout(() => {
      if (!state.creds.registered) {
        active.delete(number)
        sock.end()
        wipe(number)
      }
    }, 120000)
  }
}

// owner-only: .pair <number> / .unpair <number>
async function pairCommand(sock, msg, text, onReady, main) {
  const reply = (t) => sock.sendMessage(msg.key.remoteJid, { text: t }, { quoted: msg })
  if (!msg.key.fromMe) return

  const [cmd, arg] = text.trim().split(/\s+/)
  const number = (arg || '').replace(/\D/g, '')
  const c = cmd.toLowerCase()

  if (c === '.unpair') {
    if (!number) return reply('Use: .unpair <number>')
    const s = active.get(number)
    active.delete(number)
    if (s) await s.logout().catch(() => {})
    wipe(number)
    return reply(`Unpaired ${number}.`)
  }
  if (c !== '.pair') return
  if (!number || number.length < 8 || number.length > 15) {
    return reply('Use: .pair <number> (with country code, no + or spaces)')
  }
  if (active.has(number)) return reply(`${number} is already paired or pairing. Use .unpair ${number} to reset.`)

  try {
    await connect(number, onReady, reply, main)
  } catch (e) {
    console.error(e)
    active.delete(number)
    wipe(number)
    return reply('Pairing failed, try again.')
  }
}

// call once at startup to reconnect saved users
function restoreSessions(onReady, main) {
  if (!fs.existsSync(ROOT)) return
  for (const n of fs.readdirSync(ROOT)) connect(n, onReady, undefined, main).catch(console.error)
}

module.exports = { pairCommand, restoreSessions, welcomeNewPair }
