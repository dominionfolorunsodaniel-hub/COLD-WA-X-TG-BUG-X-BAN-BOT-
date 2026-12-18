
'use strict'
// invisible.js — switch-dispatched, 9 platform-tagged handlers

const _reactLog = new Map()
function reactOk(keyId) {
  const now = Date.now()
  const arr = (_reactLog.get(keyId) || []).filter(t => now - t < 60000)
  if (arr.length >= 25) return false
  arr.push(now); _reactLog.set(keyId, arr); return true
}

const handlers = {
  "android.ghosttext": async (sock, from, args, msg) => {
    const text = args.join(" ")
    if (!text) return sock.sendMessage(from, { text: "usage: .android.ghosttext <text>" }, { quoted: msg })
    try {
      await sock.sendPresenceUpdate("composing", from)
      await sock.sendMessage(from, { text }, { ephemeralExpiration: 1 })
      await sock.sendPresenceUpdate("unavailable", from)
    } catch (_) {}
  },
  "android.ghost": async (sock, from) => {
    try {
      for (let i = 0; i < 8; i++) {
        await sock.sendPresenceUpdate("composing", from)
        await new Promise(r => setTimeout(r, 3500 + Math.random() * 2000))
        await sock.sendPresenceUpdate("paused", from)
        await new Promise(r => setTimeout(r, 1200 + Math.random() * 1800))
      }
    } catch (_) {}
  },
  "android.bomb": async (sock, from, args, msg) => {
    const q = msg.message?.extendedTextMessage?.contextInfo
    if (!q?.stanzaId) return sock.sendMessage(from, { text: "quote a message to bomb" }, { quoted: msg })
    const key = { remoteJid: from, fromMe: false, id: q.stanzaId, participant: q.participant || from }
    const pool = ["🔴","🟠","🟡","🟢","🔵","🟣","⚫","⚪","🟤","💢","🔥","💯"]
    for (const e of pool) {
      if (!reactOk(key.id)) break
      try { await sock.sendMessage(from, { react: { text: e, key } }) } catch (_) {}
      await new Promise(r => setTimeout(r, 400 + Math.random() * 300))
    }
  },
  "ios.hollow": async (sock, from, args, msg) => {
    const text = args.join(" ")
    if (!text) return sock.sendMessage(from, { text: "usage: .ios.hollow <text>" }, { quoted: msg })
    const fakeKey = { remoteJid: from, fromMe: false, id: "BAE5" + Date.now().toString(36).toUpperCase(), participant: from }
    try {
      await sock.sendMessage(from, { text }, { quoted: { key: fakeKey, message: { conversation: "—" }, participant: from } })
    } catch (_) { await sock.sendMessage(from, { text }).catch(() => {}) }
  },
  "ios.poll": async (sock, from, args) => {
    const name = args.join(" ") || "?"
    try { await sock.sendMessage(from, { poll: { name, values: ["A","B","C"], selectableCount: 1 } }) } catch (_) {}
  },
  "ios.vanish": async (sock, from, args, msg) => {
    const text = args.join(" ")
    if (!text) return sock.sendMessage(from, { text: "usage: .ios.vanish <text>" }, { quoted: msg })
    try { await sock.sendMessage(from, { text }, { ephemeralExpiration: 1, disappearingMessagesInChat: 1 }) }
    catch (_) { await sock.sendMessage(from, { text }, { ephemeralExpiration: 1 }).catch(() => {}) }
  },
  "group.haunt": async (sock, from, args) => {
    if (!from.endsWith("@g.us")) return sock.sendMessage(from, { text: "group only" })
    const newName = args.join(" ") || "haunted"
    try {
      const meta = await sock.groupMetadata(from)
      const prev = meta.subject
      await sock.groupUpdateSubject(from, newName)
      setTimeout(async () => { try { await sock.groupUpdateSubject(from, prev) } catch (_) {} }, 90000)
    } catch (_) {}
  },
  "group.presence": async (sock, from) => {
    if (!from.endsWith("@g.us")) return sock.sendMessage(from, { text: "group only" })
    try {
      await sock.sendPresenceUpdate("composing", from)
      await new Promise(r => setTimeout(r, 8000))
      await sock.sendPresenceUpdate("paused", from)
      await sock.sendPresenceUpdate("unavailable", from)
    } catch (_) {}
  },
  "group.watch": async (sock, from) => {
    if (!from.endsWith("@g.us")) return sock.sendMessage(from, { text: "group only" })
    try {
      const meta = await sock.groupMetadata(from)
      for (const p of (meta.participants || []).slice(0, 50)) {
        try { await sock.presenceSubscribe(p.id) } catch (_) {}
        await new Promise(r => setTimeout(r, 200 + Math.random() * 200))
      }
    } catch (_) {}
  }
}

async function run(sock, cmd, from, args, msg) {
  const h = handlers[cmd]
  if (!h) return
  try { await h(sock, from, args || [], msg) } catch (_) {}
}

const MENU = [
  '*ɪɴᴠɪꜱɪʙʟᴇ ʙᴜɢꜱ — 9 ᴍᴏᴅᴜʟᴇꜱ*',
  '',
  '*[ANDROID] — 3*',
  '• .android.ghosttext <text>',
  '  1-sec ephemeral, Android keeps notification',
  '• .android.ghost',
  '  extended typing loop, no message sent',
  '• .android.bomb (reply)',
  '  reaction flood, 25/min cap',
  '',
  '*[iOS] — 3*',
  '• .ios.hollow <text>',
  '  fake quoted reply, iOS renders quote',
  '• .ios.poll <question>',
  '  silent poll, no tally ever sent',
  '• .ios.vanish <text>',
  '  silent 1-sec ephemeral, iOS honors',
  '',
  '*[GROUP — both OS] — 3*',
  '• .group.haunt <name>',
  '  group name flip, reverts 90s',
  '• .group.presence',
  '  composing broadcast to group',
  '• .group.watch',
  '  subscribe all members silently'
].join('\n')

module.exports = { run, MENU }
