const fs = require('fs'), os = require('os')
const { execFile } = require('child_process')
const pino = require('pino')
const rand = a => a[Math.floor(Math.random() * a.length)]
const get = async u => {
  const r = await fetch(u, { headers: { accept: 'application/json' } })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r
}
const MENU = {
  '⚙️ MAIN': 'menu ping alive runtime owner',
  '🎨 MEDIA': 'sticker toimg tt tomp3 bass slow fast',
  '👥 GROUP': 'tagall kick promote demote mute unmute link ginfo del',
  '🎮 FUN': 'joke fact quote 8ball dice coin rps pick rate',
  '🛠️ TOOLS': 'calc weather define short qr time password',
  '🔤 TEXT': 'upper lower reverse count binary base64 unbase64 repeat mock'
}

module.exports = async ({ sock, m, jid, cmd, args, target, reply, B }) => {
  const q = args.join(' ')
  const ctx = m.message.extendedTextMessage?.contextInfo
  const t = q || target.conversation || target.extendedTextMessage?.text || ''
  const need = u => reply('Usage: .' + u)

  if (cmd === 'menu') {
    const text = '⚡ *Lil Scott MD* ⚡\n' + Object.entries(MENU)
      .map(([k, v]) => `\n*${k}*\n` + v.split(' ').map(c => '  ▸ .' + c).join('\n')).join('\n')
    if (fs.existsSync('menu.jpg'))
      await sock.sendMessage(jid, { image: fs.readFileSync('menu.jpg'), caption: text }, { quoted: m })
    else await reply(text)
    if (fs.existsSync('menu.mp3'))
      await sock.sendMessage(jid, { audio: fs.readFileSync('menu.mp3'), mimetype: 'audio/mpeg' })
    return
  }

  const fx = { tomp3: [], bass: ['-af', 'bass=g=12'], slow: ['-af', 'atempo=0.8'], fast: ['-af', 'atempo=1.3'] }
  if (fx[cmd]) {
    if (!target.audioMessage && !target.videoMessage) return reply('Reply to audio or video.')
    const buf = await B.downloadMediaMessage({ key: m.key, message: target }, 'buffer', {},
      { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
    const i = `${os.tmpdir()}/in${Date.now()}`, o = i + '.mp3'
    try {
      fs.writeFileSync(i, buf)
      await new Promise((ok, no) => execFile('ffmpeg', ['-y', '-i', i, '-vn', ...fx[cmd], o], e => e ? no(e) : ok()))
      await sock.sendMessage(jid, { audio: fs.readFileSync(o), mimetype: 'audio/mpeg' }, { quoted: m })
    } finally {
      fs.rmSync(i, { force: true }); fs.rmSync(o, { force: true })
    }
    return
  }

  if (['kick', 'promote', 'demote', 'mute', 'unmute', 'link', 'ginfo', 'del'].includes(cmd)) {
    if (!jid.endsWith('@g.us')) return reply('Groups only.')
    const g = await sock.groupMetadata(jid)
    const me = m.key.participant
    if (!m.key.fromMe && !g.participants.some(p => p.admin && (p.id === me || p.phoneNumber === me)))
      return reply('Admins only.')
    if (cmd === 'ginfo') return reply(`*${g.subject}*\nMembers: ${g.participants.length}`)
    if (cmd === 'mute' || cmd === 'unmute') {
      await sock.groupSettingUpdate(jid, cmd === 'mute' ? 'announcement' : 'not_announcement')
      return reply('Done ✅')
    }
    if (cmd === 'link') return reply('https://chat.whatsapp.com/' + await sock.groupInviteCode(jid))
    if (cmd === 'del') {
      if (!ctx?.stanzaId) return reply('Reply to a message.')
      return sock.sendMessage(jid, { delete: { remoteJid: jid, id: ctx.stanzaId, participant: ctx.participant, fromMe: false } })
    }
    const who = ctx?.mentionedJid?.[0] || ctx?.participant
    if (!who) return reply('Tag or reply to a member.')
    await sock.groupParticipantsUpdate(jid, [who], cmd === 'kick' ? 'remove' : cmd)
    return reply('Done ✅')
  }

  switch (cmd) {
    case 'joke': {
      const j = await (await get('https://official-joke-api.appspot.com/random_joke')).json()
      return reply(`${j.setup}\n\n${j.punchline} 😂`)
    }
    case 'fact': return reply((await (await get('https://uselessfacts.jsph.pl/api/v2/facts/random')).json()).text)
    case 'quote': return reply(rand(['Start where you are.', 'Small steps still count.', 'Done beats perfect.', 'Keep going, you are closer than you think.']))
    case '8ball': return reply('🎱 ' + rand(['Yes', 'No', 'Maybe', 'Definitely', 'Ask again later']))
    case 'dice': return reply('🎲 ' + rand([1, 2, 3, 4, 5, 6]))
    case 'coin': return reply(rand(['🪙 Heads', '🪙 Tails']))
    case 'rps': return reply('I choose ' + rand(['🪨 Rock', '📄 Paper', '✂️ Scissors']))
    case 'pick': return q ? reply('👉 ' + rand(q.split(',')).trim()) : need('pick rice, beans')
    case 'rate': return reply(`⭐ ${Math.ceil(Math.random() * 10)}/10`)
    case 'weather': return q ? reply(await (await get(`https://wttr.in/${encodeURIComponent(q)}?format=3`)).text()) : need('weather Lagos')
    case 'define': {
      if (!q) return need('define hope')
      const d = await (await get('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(q))).json()
      return reply(`📖 ${q}: ${d[0].meanings[0].definitions[0].definition}`)
    }
    case 'short': return q ? reply(await (await get('https://tinyurl.com/api-create.php?url=' + encodeURIComponent(q))).text()) : need('short <link>')
    case 'qr': return t ? sock.sendMessage(jid, { image: { url: 'https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=' + encodeURIComponent(t) } }, { quoted: m }) : need('qr hello')
    case 'time': return reply('🕒 ' + new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos' }))
    case 'password': return reply(require('crypto').randomBytes(12).toString('base64url'))
  }

  const text = {
    upper: s => s.toUpperCase(), lower: s => s.toLowerCase(),
    reverse: s => [...s].reverse().join(''),
    count: s => `${s.length} characters, ${s.trim().split(/\s+/).length} words`,
    binary: s => [...Buffer.from(s)].map(b => b.toString(2).padStart(8, '0')).join(' '),
    base64: s => Buffer.from(s).toString('base64'),
    unbase64: s => Buffer.from(s, 'base64').toString(),
    repeat: s => Array(5).fill(s).join('\n'),
    mock: s => [...s].map((c, i) => i % 2 ? c.toUpperCase() : c.toLowerCase()).join('')
  }
  if (text[cmd]) return t ? reply(text[cmd](t.slice(0, 1000))) : need(cmd + ' hello')
}
