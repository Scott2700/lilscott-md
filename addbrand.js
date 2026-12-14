const fs = require('fs')
let s = fs.readFileSync('index.js', 'utf8')
if (!s.includes("require('./brand')")) {
  s = s.replace("sock.ev.on('creds.update', saveCreds)", "$&\n  require('./brand')(sock)")
  fs.writeFileSync('index.js', s)
}
