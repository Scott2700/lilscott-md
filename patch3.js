const fs = require('fs')
let s = fs.readFileSync('index.js', 'utf8')
if (s.includes("require('./webpair')")) { console.log('Already patched'); process.exit() }
let L = s.split('\n')
const main = L.findIndex(l => l.includes('const main = { sock: null }'))
if (main === -1) { console.log('Not changed: main ref not found - run the earlier .pair/.setgroup patches first'); process.exit(1) }
L.splice(main + 1, 0,
  "  const { startWebServer } = require('./webpair')",
  "  if (!global.webStarted) { global.webStarted = true; startWebServer(main, 3000, 'Lil Scott MD') }")
fs.copyFileSync('index.js', 'index.js.bak4')
fs.writeFileSync('index.js', L.join('\n'))
try { require('child_process').execSync('node --check index.js', { stdio: 'inherit' }); console.log('PATCHED OK') }
catch { fs.copyFileSync('index.js.bak4', 'index.js'); console.log('Failed, original restored') }
