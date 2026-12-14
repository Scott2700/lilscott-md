const fs = require('fs')
const s = fs.readFileSync('index.js', 'utf8')
const fix = `case 'ping': {
          const t0 = Date.now()
          const sent = await reply('Pinging...')
          await sock.sendMessage(jid, { text: 'Pong! ' + (Date.now() - t0) + ' ms', edit: sent.key })
          break
        }`
fs.writeFileSync('index.js', s.replace(/case 'ping': \{[\s\S]*?break\s*\}/, () => fix))
