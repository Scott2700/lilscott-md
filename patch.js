const fs = require('fs')
let s = fs.readFileSync('index.js', 'utf8')
if (!s.includes("require('./more')")) {
  if (!s.includes("require('./extra')")) throw new Error('Run the previous block first')
  s = s.replace("require('./extra')", "require('./more')")
    .replace("sock.ev.on('creds.update', saveCreds)", "$&\n  require('./more').init(sock)")
    .replace("if (!text.startsWith(P)) return", "$&\n    if (!require('./more').allowed(m)) return")
  fs.writeFileSync('index.js', s)
}
