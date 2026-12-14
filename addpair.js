const fs = require('fs')
let s = fs.readFileSync('index.js', 'utf8')
if (s.includes("require('./pair')")) { console.log('Already patched'); process.exit() }
const L = s.split('\n')
const a = L.findIndex(l => l.includes("sock.ev.on('messages.upsert'"))
const b = L.findIndex((l, i) => i > a && /^  \}\)\s*$/.test(l))
const p = L.findIndex((l, i) => i > a && i < b && l.includes('const P ='))
const r = L.findIndex((l, i) => i > a && i < b && l.includes('const [raw'))
if ([a, b, p, r].includes(-1)) { console.log('Not changed: layout differs'); process.exit(1) }
L.splice(b + 1, 0,
  "  }",
  "  attach(sock)",
  "  const onPaired = (s) => { s.paired = true; attach(s) }",
  "  if (!global.restored) { global.restored = true; restoreSessions(onPaired) }")
L.splice(r + 1, 0,
  "    // paired users: only their own messages, only safe commands",
  "    if (sock.paired && (!m.key.fromMe || !['menu','ping','alive','runtime','sticker','toimg'].includes(String(raw).toLowerCase()))) return")
L.splice(p, 0,
  "    if (!sock.paired && /^\\.(un)?pair\\b/i.test(text)) return pairCommand(sock, m, text, onPaired).catch(console.error)")
L.splice(a, 0,
  "  const { pairCommand, restoreSessions } = require('./pair')",
  "  const attach = (sock) => {")
fs.copyFileSync('index.js', 'index.js.bak')
fs.writeFileSync('index.js', L.join('\n'))
try { require('child_process').execSync('node --check index.js', { stdio: 'inherit' }); console.log('PATCHED OK') }
catch { fs.copyFileSync('index.js.bak', 'index.js'); console.log('Failed, original restored') }
