const fs = require('fs')
let s = fs.readFileSync('index.js', 'utf8')
if (s.includes('const main =')) { console.log('Already patched'); process.exit() }
let L = s.split('\n')

const req = L.findIndex(l => l.includes("const { pairCommand, restoreSessions } = require('./pair')"))
if (req === -1) { console.log('Not changed: pair.js not wired in yet'); process.exit(1) }
L.splice(req + 1, 0, "  const { setGroupCommand } = require('./groupconfig')")

const attachLine = L.findIndex(l => l.includes('const attach = (sock) => {'))
L.splice(attachLine, 0, "  const main = { sock: null }")

const insideAttach = L.findIndex((l, i) => i > attachLine && l.includes('const attach = (sock) => {')) // same line idx shifted
const attachOpen = L.findIndex(l => l.includes('const attach = (sock) => {'))
L.splice(attachOpen + 1, 0, "  main.sock = sock")

const pairLine = L.findIndex(l => l.includes("return pairCommand(sock, m, text, onPaired).catch(console.error)"))
if (pairLine === -1) { console.log('Not changed: pairCommand call not found'); process.exit(1) }
L[pairLine] = L[pairLine].replace(
  "pairCommand(sock, m, text, onPaired)",
  "pairCommand(sock, m, text, onPaired, main)"
)
L.splice(pairLine, 0, "    if (!sock.paired && text.trim().toLowerCase() === '.setgroup') return setGroupCommand(sock, m, text).catch(console.error)")

const restoreLine = L.findIndex(l => l.includes('restoreSessions(onPaired)'))
if (restoreLine !== -1) L[restoreLine] = L[restoreLine].replace('restoreSessions(onPaired)', 'restoreSessions(onPaired, main)')

fs.copyFileSync('index.js', 'index.js.bak3')
fs.writeFileSync('index.js', L.join('\n'))
try { require('child_process').execSync('node --check index.js', { stdio: 'inherit' }); console.log('PATCHED OK') }
catch { fs.copyFileSync('index.js.bak3', 'index.js'); console.log('Failed, original restored') }
