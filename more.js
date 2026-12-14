const fs = require('fs'), os = require('os')
const { execFile } = require('child_process')
const pino = require('pino')
let db = { mode: 'public', banned: [], g: {}, set: {} }
try { db = { ...db, ...JSON.parse(fs.readFileSync('data.json')) } } catch {}
const save = () => fs.writeFileSync('data.json', JSON.stringify(db))
const group = j => db.g[j] || (db.g[j] = { warns: {} })
const rand = a => a[Math.floor(Math.random() * a.length)]
const tag = j => '@' + j.split('@')[0]
const enc = encodeURIComponent
const json = async u => {
  const r = await fetch(u)
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.json()
}
const senderOf = m => m.key.participant || m.key.remoteJid
const isAdmin = (g, id) => g.participants.some(p => p.admin && (p.id === id || p.phoneNumber === id))

const SECTIONS = {
'🎮 GENERAL': '📜menu show menu|💚alive bot status|👑owner owner number|🏓ping speed test|🕒time date and time|📣channel my channel|🗣️echo repeat text|🎲dice roll dice|🪙coin flip coin|🤔choose pick a, b|⏱️uptime time online',
'🧠 AI & TOOLS': '🎨imagine AI picture|⛅weather city weather|🧮calc maths|📖define meaning|🌍tr translate (fr hello)|🔊tts text to voice|📚wiki summary|🔳qr QR code|🔗short short link|📊poll q / a / b|⏰remind 10m text|💱currency 100 usd ngn|🐙gitstalk GitHub user|🔐password strong password',
'🎉 FUN': '😂joke random joke|🧠fact cool fact|💬quote motivation|🎱8ball ask|✊rps play|📊rate rate it|🫣truth question|😈dare challenge|🤗hug tag someone|👋slap tag someone|🔥roast playful roast|💐compliment be nice|😏pickup pickup line|🌈vibe vibe check|🔮aura aura points|💘ship love percent',
'🎬 MEDIA': '🖼️sticker make sticker|📷toimg sticker to photo|🎵tt TikTok video|🎧tomp3 video to mp3|🎤toptt voice note|🔊bass boost|🎙️deep deep voice|🌙nightcore faster, higher|🐢slow slow down|⏩fast speed up|⏪reverse backwards|🤖robot robot voice|🐿️chipmunk voice|👶baby voice|😈demon voice',
'🛡️ GROUP ADMINS': '📢tagall mention all|👻hidetag silent tag|🚪kick remove|⬆️promote make admin|⬇️demote remove admin|🔇mute admins only|🔊unmute open chat|⚠️warn 3 = kick|📋warnings check|✅resetwarn clear|🔗antilink on/off|👋welcome on/off|🚶goodbye on/off|💬setwelcome text|✏️setgoodbye text|📜rules show|📝setrules save|ℹ️ginfo group info|🛡️listadmins admins|🔗link invite link|♻️revoke reset link|🔒lock group info|🔓unlock group info|✏️setname rename|📝setdesc description|☑️acceptall approve joins|🗑️del delete message',
'✨ TEXT & MORE': '🔠upper caps|🔡lower small|🙃flip upside down|🤪mock mOcK|🔢binary encode|🧬base64 encode|🔓unbase64 decode|🔁repeat x5|📏count letters|✒️bold bold|🖋️italic italic|➖strike strike|⌨️mono monospace|🪪whoami your info|📸getpp profile photo|🆔jid chat ids',
'👑 OWNER ONLY': '⚙️mode private/public|🚫banuse ban from bot|✅unbanuse unban|📋banlist banned|📷setpp set bot photo|🔣customprefix change prefix|📵anticall on/off|👀autoread on/off|⌨️autotyping on/off|📊stats uptime, RAM'
}

function init(sock) {
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    const m = messages[0]
    if (type !== 'notify' || !m?.message || m.key.fromMe) return
    const jid = m.key.remoteJid
    if (jid === 'status@broadcast') return
    try {
      if (db.set.autoread) await sock.readMessages([m.key])
      if (db.set.autotyping) await sock.sendPresenceUpdate('composing', jid)
      const text = m.message.conversation || m.message.extendedTextMessage?.text || ''
      if (db.g[jid]?.antilink && /https?:\/\/|chat\.whatsapp\.com/i.test(text)) {
        if (!isAdmin(await sock.groupMetadata(jid), senderOf(m)))
          await sock.sendMessage(jid, { delete: m.key })
      }
    } catch (e) { console.log(e.message) }
  })
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    const g = db.g[id]
    const on = action === 'add' ? g?.welcome : action === 'remove' ? g?.goodbye : false
    if (!on) return
    const text = action === 'add' ? g.hi || 'Welcome {user} 👋' : g.bye || 'Goodbye {user} 👋'
    for (const p of participants) {
      const u = typeof p === 'string' ? p : p.id
      await sock.sendMessage(id, { text: text.replace('{user}', tag(u)), mentions: [u] }).catch(() => {})
    }
  })
  sock.ev.on('call', async calls => {
    if (!db.set.anticall) return
    for (const c of calls) if (c.status === 'offer') await sock.rejectCall(c.id, c.from).catch(() => {})
  })
}

const allowed = m => m.key.fromMe || (db.mode !== 'private' && !db.banned.includes(senderOf(m).split('@')[0]))

async function run(x) {
  const { sock, m, jid, cmd, args, target, reply, B } = x
  const ctx = m.message.extendedTextMessage?.contextInfo
  const q = args.join(' ')
  const t = q || target.conversation || target.extendedTextMessage?.text || ''
  const sender = senderOf(m)
  const who = ctx?.mentionedJid?.[0] || ctx?.participant || sender
  const send = c => sock.sendMessage(jid, c, { quoted: m })
  const mention = (text, ids) => send({ text, mentions: ids })
  const need = u => reply('Usage: .' + u)

  if (cmd === 'menu') {
    const total = Object.values(SECTIONS).join('|').split('|').length
    const up = Math.floor(process.uptime() / 60)
    let out = `╭───「 🤖 *LIL SCOTT MD* 」───╮\n│ ⚡ Version: v1.9.8\n│ 🔢 Commands: ${total}\n│ 🌍 Mode: ${db.mode}\n│ ⏳ Uptime: ${Math.floor(up / 60)}h ${up % 60}m\n│ 📅 Date: ${new Date().toDateString()}\n│ 🧠 RAM: ${Math.round(process.memoryUsage().rss / 1048576)} MB\n╰──────────────╯\n`
    for (const [name, list] of Object.entries(SECTIONS)) {
      out += `\n┌── ${name} ──\n` + list.split('|').map(s => {
        const [, icon, c, d] = s.match(/^([^a-z0-9]+)([a-z0-9]+) (.*)$/)
        return `│ ${icon} *${db.set.prefix || '.'}${c}* — ${d}`
      }).join('\n') + '\n└─────────────\n'
    }
    out += '\n✨ _LIL SCOTT MD • Fast • Reliable_ ✨\n📣 Follow: https://whatsapp.com/channel/0029Vb9eHWbDTkKCl8DSlB3A'
    if (fs.existsSync('menu.jpg')) await send({ image: fs.readFileSync('menu.jpg') })
    await reply(out)
    if (fs.existsSync('menu.mp3')) await send({ audio: fs.readFileSync('menu.mp3'), mimetype: 'audio/mpeg' })
    return
  }

  const rate = r => `aresample=44100,asetrate=${r},aresample=44100`
  const fx = {
    deep: rate(35000) + ',atempo=1.25', nightcore: rate(55125), chipmunk: rate(66150) + ',atempo=0.75',
    baby: rate(60000) + ',atempo=0.8', demon: rate(28000) + ',atempo=1.4', reverse: 'areverse',
    robot: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75",
    toptt: 'anull'
  }
  if (fx[cmd] && (target.audioMessage || target.videoMessage)) {
    const buf = await B.downloadMediaMessage({ key: m.key, message: target }, 'buffer', {},
      { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
    const ptt = cmd === 'toptt'
    const i = `${os.tmpdir()}/a${Date.now()}`, o = i + (ptt ? '.ogg' : '.mp3')
    try {
      fs.writeFileSync(i, buf)
      await new Promise((ok, no) => execFile('ffmpeg', ['-y', '-i', i, '-vn', '-af', fx[cmd], ...(ptt ? ['-c:a', 'libopus'] : []), o], e => e ? no(e) : ok()))
      await send({ audio: fs.readFileSync(o), mimetype: ptt ? 'audio/ogg; codecs=opus' : 'audio/mpeg', ptt })
    } finally { fs.rmSync(i, { force: true }); fs.rmSync(o, { force: true }) }
    return
  }
  if (fx[cmd] && cmd !== 'reverse') return reply('Reply to an audio or video.')

  const admin = 'hidetag warn warnings resetwarn antilink welcome goodbye setwelcome setgoodbye setrules listadmins revoke lock unlock setname setdesc acceptall'.split(' ')
  if (admin.includes(cmd) || cmd === 'rules') {
    if (!jid.endsWith('@g.us')) return reply('Groups only.')
    const meta = await sock.groupMetadata(jid), g = group(jid)
    if (cmd === 'rules') return reply(g.rules || 'No rules set.')
    if (!m.key.fromMe && !isAdmin(meta, sender)) return reply('Admins only.')
    const done = () => { save(); return reply('Done ✅') }
    if (['antilink', 'welcome', 'goodbye'].includes(cmd)) {
      if (!['on', 'off'].includes(q)) return need(cmd + ' on/off')
      g[cmd] = q === 'on'; return done()
    }
    const field = { setwelcome: 'hi', setgoodbye: 'bye', setrules: 'rules' }[cmd]
    if (field) { if (!q) return need(cmd + ' text'); g[field] = q; return done() }
    const ids = meta.participants.map(p => p.id)
    if (cmd === 'hidetag') return sock.sendMessage(jid, { text: t || '📢', mentions: ids })
    if (cmd === 'listadmins') {
      const a = meta.participants.filter(p => p.admin).map(p => p.id)
      return mention(a.map(tag).join('\n'), a)
    }
    if (cmd === 'warn' || cmd === 'resetwarn' || cmd === 'warnings') {
      if (who === sender) return reply('Tag or reply to a member.')
      if (cmd === 'resetwarn') { delete g.warns[who]; return done() }
      if (cmd === 'warn') g.warns[who] = (g.warns[who] || 0) + 1
      save()
      const n = g.warns[who] || 0
      await mention(`⚠️ ${tag(who)}: ${n}/3 warnings`, [who])
      if (cmd === 'warn' && n >= 3) {
        await sock.groupParticipantsUpdate(jid, [who], 'remove')
        delete g.warns[who]; save()
      }
      return
    }
    if (cmd === 'revoke') await sock.groupRevokeInvite(jid)
    if (cmd === 'lock' || cmd === 'unlock') await sock.groupSettingUpdate(jid, cmd === 'lock' ? 'locked' : 'unlocked')
    if (cmd === 'setname') { if (!q) return need('setname name'); await sock.groupUpdateSubject(jid, q) }
    if (cmd === 'setdesc') { if (!q) return need('setdesc text'); await sock.groupUpdateDescription(jid, q) }
    if (cmd === 'acceptall') {
      const list = await sock.groupRequestParticipantsList(jid)
      if (list.length) await sock.groupRequestParticipantsUpdate(jid, list.map(p => p.jid), 'approve')
    }
    return done()
  }

  if (['mode', 'banuse', 'unbanuse', 'banlist', 'setpp', 'anticall', 'autoread', 'autotyping', 'stats'].includes(cmd)) {
    if (!m.key.fromMe) return reply('Owner only.')
    const num = (ctx?.participant || q).split('@')[0].replace(/\D/g, '')
    if (cmd === 'stats') return reply(`Uptime: ${Math.floor(process.uptime() / 60)}m\nRAM: ${Math.round(process.memoryUsage().rss / 1048576)} MB`)
    if (cmd === 'banlist') return reply(db.banned.join('\n') || 'Empty')
    if (cmd === 'setpp') {
      if (!target.imageMessage) return reply('Send or reply to a photo.')
      const buf = await B.downloadMediaMessage({ key: m.key, message: target }, 'buffer', {},
        { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
      await sock.updateProfilePicture(B.jidNormalizedUser(sock.user.id), buf)
    } else if (cmd === 'mode') {
      if (!['private', 'public'].includes(q)) return need('mode private/public')
      db.mode = q
    } else if (cmd === 'banuse') { if (!num) return need('banuse number'); db.banned.push(num) }
    else if (cmd === 'unbanuse') db.banned = db.banned.filter(n => n !== num)
    else { if (!['on', 'off'].includes(q)) return need(cmd + ' on/off'); db.set[cmd] = q === 'on' }
    save(); return reply('Done ✅')
  }

  const social = {
    hug: ['hugs'], slap: ['playfully slaps'], roast: ['your Wi-Fi has more personality than you 😂, no offence', 'you bring everyone joy when you log off 😜'],
    compliment: ['you light up the chat ✨', 'you are doing great 💪'],
    pickup: ['are you Wi-Fi? I feel a connection 😏', 'are you a charger? I die without you 🔋']
  }
  if (social[cmd]) {
    const line = cmd === 'hug' || cmd === 'slap' ? `${tag(sender)} ${social[cmd][0]} ${tag(who)}` : `${tag(who)} ${rand(social[cmd])}`
    return mention(line, [sender, who])
  }
  const styles = { bold: '*', italic: '_', strike: '~', mono: '```' }
  if (styles[cmd]) return t ? reply(styles[cmd] + t + styles[cmd]) : need(cmd + ' text')

  switch (cmd) {
    case 'vo': case 'viewonce': {
  const q = m.message?.extendedTextMessage?.contextInfo?.quotedMessage
  const type = q?.imageMessage ? 'image' : q?.videoMessage ? 'video' : null
  if (!type) return reply('Reply to a photo or video with .vo')
  const media = q[type + 'Message']
  if (media.viewOnce) return reply('That one is already view once.')
  const { downloadContentFromMessage } = await import('@whiskeysockets/baileys')
  const chunks = []
  for await (const c of await downloadContentFromMessage(media, type)) chunks.push(c)
  return send({ [type]: Buffer.concat(chunks), viewOnce: true, caption: media.caption || '' })
}
case 'channel': return reply('📣 Follow my channel:\nhttps://whatsapp.com/channel/0029Vb9eHWbDTkKCl8DSlB3A')
    case 'customprefix': {
      if (!m.key.fromMe) return reply('Owner only.')
      const p = q === 'reset' ? '.' : q
      if (!/^[!-\/:-@#]$/.test(p)) return reply('Usage: .customprefix ! (or reset)')
      db.set.prefix = p; save()
      return reply('Prefix is now ' + p)
    }
    case 'echo': return t ? reply(t) : need('echo text')
    case 'choose': return q ? reply('👉 ' + rand(q.split(',')).trim()) : need('choose a, b')
    case 'uptime': return reply(`⏱️ ${Math.floor(process.uptime() / 60)} minutes`)
    case 'truth': return reply(rand(['What is your biggest fear?', 'Who was your first crush?', 'What is the last lie you told?']))
    case 'dare': return reply(rand(['Send your last emoji 10 times', 'Type with your eyes closed', 'Send a voice note singing']))
    case 'vibe': return mention(`🌈 ${tag(who)} vibe: ${Math.ceil(Math.random() * 100)}/100`, [who])
    case 'aura': return mention(`🔮 ${tag(who)} aura: ${Math.ceil(Math.random() * 1000)} points`, [who])
    case 'ship': {
      const [a = sender, b = who] = ctx?.mentionedJid || []
      return mention(`💘 ${tag(a)} + ${tag(b)} = ${Math.ceil(Math.random() * 100)}%`, [a, b])
    }
    case 'imagine': return q ? send({ image: { url: 'https://image.pollinations.ai/prompt/' + enc(q) }, caption: q }) : need('imagine a lion')
    case 'tr': {
      const [lang, ...rest] = args
      const s = rest.join(' ') || ctx?.quotedMessage?.conversation
      if (!lang || !s) return need('tr fr good morning')
      const d = await json(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${enc(lang)}&dt=t&q=${enc(s)}`)
      return reply(d[0].map(p => p[0]).join(''))
    }
    case 'tts': return t ? send({ audio: { url: `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=${enc(t.slice(0, 200))}` }, mimetype: 'audio/mpeg' }) : need('tts hello')
    case 'wiki': return q ? reply((await json('https://en.wikipedia.org/api/rest_v1/page/summary/' + enc(q))).extract) : need('wiki Nigeria')
    case 'poll': {
      const [name, ...values] = q.split(/[|\/]/).map(s => s.trim()).filter(Boolean)
      return values.length > 1 ? sock.sendMessage(jid, { poll: { name, values, selectableCount: 1 } }) : need('poll question / a / b')
    }
    case 'remind': {
      const p = (args[0] || '').match(/^(\d+)([smh])$/)
      const ms = p && p[1] * { s: 1000, m: 60000, h: 3600000 }[p[2]]
      if (!ms || ms > 86400000) return need('remind 10m drink water')
      setTimeout(() => reply('⏰ ' + (args.slice(1).join(' ') || 'Reminder')).catch(() => {}), ms)
      return reply('Reminder set ✅')
    }
    case 'currency': {
      const [n, from = '', to = ''] = args
      if (!+n || !to) return need('currency 100 usd ngn')
      const d = await json('https://open.er-api.com/v6/latest/' + enc(from.toUpperCase()))
      const r = d.rates?.[to.toUpperCase()]
      return reply(r ? `💱 ${(n * r).toFixed(2)} ${to.toUpperCase()}` : 'Unknown currency.')
    }
    case 'gitstalk': {
      if (!q) return need('gitstalk username')
      const d = await json('https://api.github.com/users/' + enc(q))
      return reply(`🐙 ${d.login}\nRepos: ${d.public_repos}\nFollowers: ${d.followers}\n${d.html_url}`)
    }
    case 'flip': {
      const map = 'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz'
      return t ? reply([...t.toLowerCase()].map(c => /[a-z]/.test(c) ? [...map][c.charCodeAt(0) - 97] : c).reverse().join('')) : need('flip hello')
    }
    case 'whoami': return mention(`🪪 ${m.pushName || ''}\n${tag(sender)}`, [sender])
    case 'jid': return reply(`Chat: ${jid}\nSender: ${sender}`)
    case 'getpp': {
      const url = await sock.profilePictureUrl(who, 'image').catch(() => null)
      return url ? send({ image: { url } }) : reply('No visible profile photo.')
    }
  }
  return require('./extra')(x)
}
module.exports = Object.assign(run, { init, allowed, prefix: () => db.set.prefix || '.' })
