const fs = require('fs')
let m = fs.readFileSync('more.js', 'utf8')
if (!m.includes("case 'customprefix'")) {
  m = m.replace("case 'echo':", () => `case 'customprefix': {
      if (!m.key.fromMe) return reply('Owner only.')
      const p = q === 'reset' ? '.' : q
      if (!/^[!-\\/:-@#]$/.test(p)) return reply('Usage: .customprefix ! (or reset)')
      db.set.prefix = p; save()
      return reply('Prefix is now ' + p)
    }
    case 'echo':`)
    .replace('*.${c}*', () => "*${db.set.prefix || '.'}${c}*")
    .replace('|📵anticall on/off', () => '|🔣customprefix change prefix|📵anticall on/off')
    .replace('{ init, allowed }', () => "{ init, allowed, prefix: () => db.set.prefix || '.' }")
  fs.writeFileSync('more.js', m)
}
let i = fs.readFileSync('index.js', 'utf8')
if (!i.includes("require('./more').prefix()")) {
  i = i.replace('if (!text.startsWith(P)) return', () => "const P = text.startsWith('.customprefix') ? '.' : require('./more').prefix()\n    if (!text.startsWith(P)) return")
  fs.writeFileSync('index.js', i)
}
