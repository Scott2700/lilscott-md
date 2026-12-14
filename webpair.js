// webpair.js - a public page: visitor enters their OWN number, ticks "I agree",
// gets a pairing code on screen. Reuses pair.js's group/channel welcome.
const fs = require('fs')
const path = require('path')
const express = require('express')
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  Browsers
} = require('@whiskeysockets/baileys')
const { welcomeNewPair } = require('./pair')

const ROOT = path.join(__dirname, 'sessions_web')
const LIMIT = 4
const active = new Map() // number -> socket

const wipe = (number) =>
  fs.rmSync(path.join(ROOT, number), { recursive: true, force: true })

function page(botName) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${botName}</title>
<style>
body{font-family:system-ui,sans-serif;background:#0b0b14;color:#eee;max-width:480px;margin:40px auto;padding:0 16px}
input[type=text]{width:100%;padding:12px;border-radius:8px;border:1px solid #333;background:#15151f;color:#eee;box-sizing:border-box;font-size:16px}
button{width:100%;padding:14px;border:0;border-radius:8px;background:linear-gradient(90deg,#6c5ce7,#a06cff);color:#fff;font-weight:600;margin-top:12px;font-size:16px}
.box{background:#13131d;border:1px solid #2a2a3a;border-radius:12px;padding:16px;margin:16px 0}
.stat{display:inline-block;width:48%;vertical-align:top}
#result{font-size:1.3em;font-weight:700;text-align:center;margin-top:16px;min-height:1.5em}
small{color:#999}
label{display:block;margin:10px 0}
</style></head><body>
<h2>Link your WhatsApp</h2>
<p>Get your own bot in under a minute</p>
<div class="box">
  <div class="stat">ACTIVE<br><b id="active">-</b></div>
  <div class="stat">LIMIT<br><b>${LIMIT}</b></div>
</div>
<div class="box"><small>While linked, the bot runs on your account and can read your chats. Send <b>.unpair</b> any time, or remove it in WhatsApp &rarr; Linked devices.</small></div>
<form id="f">
  <label>WhatsApp number</label>
  <input type="text" name="number" placeholder="e.g. 2348012345678" required>
  <small>Include country code, digits only</small>
  <label><input type="checkbox" name="consent" required> I understand and agree</label>
  <button type="submit">Generate pairing code</button>
</form>
<div id="result"></div>
<script>
fetch('/pair/status').then(r=>r.json()).then(d => document.getElementById('active').textContent = d.active)
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault()
  const number = e.target.number.value.replace(/\\D/g,'')
  const consent = e.target.consent.checked
  const btn = e.target.querySelector('button')
  btn.disabled = true
  document.getElementById('result').textContent = 'Generating...'
  try {
    const res = await fetch('/pair/generate', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({number, consent}) })
    const data = await res.json()
    document.getElementById('result').textContent = data.code ? ('Your code: ' + data.code) : data.error
  } catch (err) {
    document.getElementById('result').textContent = 'Something went wrong, try again.'
  }
  btn.disabled = false
})
</script>
</body></html>`
}

async function connectWeb(number, main) {
  const { state, saveCreds } = await useMultiFileAuthState(path.join(ROOT, number))
  let isFresh = !state.creds.registered
  const sock = makeWASocket({ auth: state, browser: Browsers.ubuntu('Chrome') })
  active.set(number, sock)
  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open' && isFresh) {
      isFresh = false
      welcomeNewPair(number, main, sock).catch(console.error)
    }
    if (connection === 'close') {
      if (active.get(number) !== sock) return
      const code = lastDisconnect?.error?.output?.statusCode
      if (code !== DisconnectReason.loggedOut && state.creds.registered) {
        setTimeout(() => connectWeb(number, main).catch(console.error), 3000)
      } else {
        active.delete(number)
        wipe(number)
      }
    }
  })

  if (!state.creds.registered) {
    await new Promise((r) => setTimeout(r, 3000))
    return await sock.requestPairingCode(number)
  }
  return null
}

// main: { sock } - your owner bot's live connection, for the group auto-add
function startWebServer(main, port, botName) {
  const app = express()
  app.use(express.json())
  app.get('/pair', (req, res) => res.send(page(botName || 'Pair bot')))
  app.get('/pair/status', (req, res) => res.json({ active: active.size, limit: LIMIT }))
  app.post('/pair/generate', async (req, res) => {
    const number = String(req.body.number || '').replace(/\D/g, '')
    if (!req.body.consent) return res.json({ error: 'You must agree first.' })
    if (!number || number.length < 8 || number.length > 15) return res.json({ error: 'Enter a valid number with country code.' })
    if (active.has(number)) return res.json({ error: 'Already paired or pairing.' })
    if (active.size >= LIMIT) return res.json({ error: 'Limit reached, try again later.' })
    try {
      const code = await connectWeb(number, main)
      res.json({ code })
    } catch (e) {
      console.error('web pairing failed:', e?.message)
      active.delete(number)
      wipe(number)
      res.json({ error: 'Pairing failed, try again.' })
    }
  })
  app.listen(port, () => console.log(`Pairing page running on port ${port} (path /pair)`))
}

module.exports = { startWebServer }
