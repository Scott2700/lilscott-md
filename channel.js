const fs = require('fs')
const link = 'https://whatsapp.com/channel/0029Vb9eHWbDTkKCl8DSlB3A'
let s = fs.readFileSync('more.js', 'utf8')
if (!s.includes("case 'channel'")) {
  s = s.replace("case 'echo':", () => `case 'channel': return reply('📣 Follow my channel:\\n${link}')\n    case 'echo':`)
    .replace('|🗣️echo repeat text', () => '|📣channel my channel|🗣️echo repeat text')
    .replace('Fast • Reliable_ ✨', () => `Fast • Reliable_ ✨\\n📣 Follow: ${link}`)
  fs.writeFileSync('more.js', s)
}
