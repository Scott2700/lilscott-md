const fs = require('fs')
const files = ['more.js', 'index.js'].filter(f => fs.existsSync(f))
const file = files.find(f => /case\s+['"]/.test(fs.readFileSync(f, 'utf8')))
if (!file) throw new Error('No case list found')
let src = fs.readFileSync(file, 'utf8')
if (/case\s+['"]vo['"]/.test(src)) { console.log('.vo is already in ' + file); process.exit() }
const all = files.map(f => fs.readFileSync(f, 'utf8')).join('\n')
const v = (all.match(/\b(\w+)\.key\.remoteJid/) || [])[1] || 'm'
const code = String.raw`case 'vo': case 'viewonce': {
  const q = MSG.message?.extendedTextMessage?.contextInfo?.quotedMessage
  const type = q?.imageMessage ? 'image' : q?.videoMessage ? 'video' : null
  if (!type) return reply('Reply to a photo or video with .vo')
  const media = q[type + 'Message']
  if (media.viewOnce) return reply('That one is already view once.')
  const { downloadContentFromMessage } = await import('@whiskeysockets/baileys')
  const chunks = []
  for await (const c of await downloadContentFromMessage(media, type)) chunks.push(c)
  return send({ [type]: Buffer.concat(chunks), viewOnce: true, caption: media.caption || '' })
}
`.replace('MSG', v)
fs.writeFileSync(file + '.bak', src)
fs.writeFileSync(file, src.replace(/case\s+['"]/, m => code + m))
console.log('Added .vo to ' + file)
