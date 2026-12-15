const fs = require('fs')
const os = require('os')
const path = require('path')
const readline = require('readline')
const { execFile } = require('child_process')
const pino = require('pino')

const NAME = 'Lil Scott MD'
const VERSION = 'v1.9.8'
const P = '.'

const ask = q => new Promise(res => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  rl.question(q, a => { rl.close(); res(a.trim()) })
})

const ffmpeg = args => new Promise((res, rej) =>
  execFile('ffmpeg', ['-y', ...args], err => err ? rej(err) : res()))

async function convert(buf, inExt, outExt, args) {
  const base = path.join(os.tmpdir(), 'ls' + Date.now() + Math.floor(Math.random() * 1e4))
  const input = `${base}.${inExt}`, output = `${base}_out.${outExt}`
  try {
    fs.writeFileSync(input, buf)
    await ffmpeg(['-i', input, ...args, output])
    return fs.readFileSync(output)
  } finally {
    for (const f of [input, output]) fs.rmSync(f, { force: true })
  }
}

async function start() {
  const B = await import('@whiskeysockets/baileys')
  const makeWASocket = B.makeWASocket || B.default.default || B.default
  const { state, saveCreds } = await B.useMultiFileAuthState('session')
  const { version } = await B.fetchLatestBaileysVersion()
  const sock = makeWASocket({
    version, auth: state,
    logger: pino({ level: 'silent' }),
    browser: B.Browsers.ubuntu('Chrome')
  })
  sock.ev.on('creds.update', saveCreds)
  require('./brand')(sock)
  require('./more').init(sock)

  if (!state.creds.registered && process.stdin.isTTY) {
    const num = (await ask('Your WhatsApp number (with country code): ')).replace(/\D/g, '')
    setTimeout(async () => {
      try { console.log('PAIRING CODE:', await sock.requestPairingCode(num)) }
      catch (e) { console.log('Pairing failed:', e.message) }
    }, 3000)
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') console.log(`${NAME} ${VERSION} is online`)
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode
      if (code !== B.DisconnectReason.loggedOut) setTimeout(start, 3000)
      else console.log('Logged out. Delete the session folder and restart.')
    }
  })

  const { pairCommand, restoreSessions } = require('./pair')
  const { setGroupCommand } = require('./groupconfig')
  const main = { sock: null }
  const { startWebServer } = require('./webpair')
  if (!global.webStarted) { global.webStarted = true; startWebServer(main, process.env.PORT || 3000, 'Lil Scott MD') }
  const attach = (sock) => {
  main.sock = sock
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    const m = messages[0]
    if (!m?.message) return
    const jid = m.key.remoteJid
    const msg = m.message.ephemeralMessage?.message || m.message
    const text = msg.conversation || msg.extendedTextMessage?.text ||
      msg.imageMessage?.caption || msg.videoMessage?.caption || ''
    if (!sock.paired && text.trim().toLowerCase() === '.setgroup') return setGroupCommand(sock, m, text).catch(console.error)
    if (!sock.paired && /^\.(un)?pair\b/i.test(text)) return pairCommand(sock, m, text, onPaired, main).catch(console.error)
    const P = text.startsWith('.customprefix') ? '.' : require('./more').prefix()
    if (!text.startsWith(P)) return
    if (!require('./more').allowed(m)) return

    const [raw, ...args] = text.slice(1).trim().split(/\s+/)
    // paired users: only their own messages, only safe commands
    if (sock.paired && (!m.key.fromMe || !['menu','ping','alive','runtime','sticker','toimg'].includes(String(raw).toLowerCase()))) return
    const cmd = (raw || '').toLowerCase()
    const quoted = msg.extendedTextMessage?.contextInfo?.quotedMessage
    const target = quoted || msg
    const reply = t => sock.sendMessage(jid, { text: t }, { quoted: m })
    const download = message => B.downloadMediaMessage(
      { key: m.key, message }, 'buffer', {},
      { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })

    try {
      switch (cmd) {
        default: await require('./more')({ sock, m, jid, cmd, args, target, reply, B }); break
        case 'oldmenu': {
          const menu = `*${NAME}* ${VERSION}\n\n` +
            ['menu', 'ping', 'alive', 'runtime', 'sticker', 'toimg',
             'tt <link>', 'tagall', 'calc 5*3', 'owner'].map(c => `• ${P}${c}`).join('\n')
          if (fs.existsSync('menu.jpg'))
            await sock.sendMessage(jid, { image: fs.readFileSync('menu.jpg'), caption: menu }, { quoted: m })
          else await reply(menu)
          if (fs.existsSync('menu.mp3'))
            await sock.sendMessage(jid, { audio: fs.readFileSync('menu.mp3'), mimetype: 'audio/mpeg' })
          break
        }
        case 'ping': {
          const ms = Math.max(0, Date.now() - Number(m.messageTimestamp) * 1000)
          await reply(`Pong! ${ms} ms`)
          break
        }
        case 'alive':
          await reply(`${NAME} ${VERSION} is alive ✅`)
          break
        case 'runtime': {
          const s = Math.floor(process.uptime())
          await reply(`Uptime: ${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m ${s % 60}s`)
          break
        }
        case 'sticker':
        case 's': {
          const img = target.imageMessage, vid = target.videoMessage
          if (!img && !vid) return reply('Send or reply to an image/short video with .sticker')
          const vf = 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,' +
            'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000'
          const webp = await convert(await download(target), img ? 'jpg' : 'mp4', 'webp',
            img ? ['-vf', vf] : ['-t', '6', '-vf', `fps=12,${vf}`, '-loop', '0', '-an', '-q:v', '50'])
          await sock.sendMessage(jid, { sticker: webp }, { quoted: m })
          break
        }
        case 'toimg': {
          if (!target.stickerMessage) return reply('Reply to a still sticker with .toimg')
          if (target.stickerMessage.isAnimated) return reply('Animated stickers are not supported.')
          const png = await convert(await download(target), 'webp', 'png', [])
          await sock.sendMessage(jid, { image: png }, { quoted: m })
          break
        }
        case 'tt': {
          if (!/tiktok\.com/i.test(args[0] || '')) return reply('Usage: .tt <TikTok link>')
          const r = await fetch('https://www.tikwm.com/api/?url=' + encodeURIComponent(args[0]))
          const j = await r.json()
          if (!j.data?.play) return reply('Could not get that video.')
          await sock.sendMessage(jid, { video: { url: j.data.play }, caption: j.data.title || NAME }, { quoted: m })
          break
        }
        case 'tagall': {
          if (!jid.endsWith('@g.us')) return reply('Groups only.')
          const { participants } = await sock.groupMetadata(jid)
          const sender = m.key.participant
          const isAdmin = m.key.fromMe || participants.some(p => p.admin && p.id === sender)
          if (!isAdmin) return reply('Admins only.')
          const ids = participants.map(p => p.id)
          await sock.sendMessage(jid, { text: ids.map(i => '@' + i.split('@')[0]).join(' '), mentions: ids })
          break
        }
        case 'calc': {
          const exp = args.join('')
          if (!/^[\d+\-*/().%]+$/.test(exp) || exp.includes('**')) return reply('Usage: .calc 5*3')
          await reply(`= ${Function('return (' + exp + ')')()}`)
          break
        }
        case 'owner':
          {
          const n = sock.user.id.split(':')[0].split('@')[0]
          const vcard = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Lil Scott',
            'TEL;type=CELL;waid=' + n + ':+' + n, 'END:VCARD'].join('\n')
          await sock.sendMessage(jid, { react: { text: '👑', key: m.key } })
          await sock.sendMessage(jid, { contacts: { displayName: 'Lil Scott', contacts: [{ vcard }] } }, { quoted: m })
          }
          break
      }
    } catch (e) {
      console.log(cmd, e.message)
      await reply('Command failed, try again.').catch(() => {})
    }
  })
  }
  attach(sock)
  const onPaired = (s) => { s.paired = true; attach(s) }
  if (!global.restored) { global.restored = true; restoreSessions(onPaired, main) }
}

start()
