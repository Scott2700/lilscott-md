const fs = require('fs')
const old = "await reply('Owner: wa.me/' + sock.user.id.split(':')[0])"
const card = `{
          const n = sock.user.id.split(':')[0].split('@')[0]
          const vcard = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Lil Scott',
            'TEL;type=CELL;waid=' + n + ':+' + n, 'END:VCARD'].join('\\n')
          await sock.sendMessage(jid, { react: { text: '👑', key: m.key } })
          await sock.sendMessage(jid, { contacts: { displayName: 'Lil Scott', contacts: [{ vcard }] } }, { quoted: m })
          }`
const s = fs.readFileSync('index.js', 'utf8')
if (!s.includes(old)) console.log('Owner line not found (maybe already updated)')
else {
  fs.writeFileSync('index.js', s.replace(old, () => card))
  console.log('Owner updated')
}
