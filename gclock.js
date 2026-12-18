'use strict'
// gclock.js — persistent group lock: kick-on-join + JS-styled lock message
const fs = require('fs-extra')
const path = require('path')

const LOCK_PATH = path.join(process.cwd(), 'gc-locks.json')

function _load() {
  try { return fs.readJsonSync(LOCK_PATH) || {} } catch { return {} }
}
function _save(d) {
  try { fs.writeJsonSync(LOCK_PATH, d, { spaces: 2 }) } catch {}
}
function isLocked(jid) { return !!_load()[String(jid)] }
function getLock(jid) { return _load()[String(jid)] || null }
function setLock(jid, message, by) {
  const d = _load()
  d[String(jid)] = {
    message: String(message || 'Hello World'),
    lockedAt: Date.now(),
    by: String(by || '')
  }
  _save(d)
  return d[String(jid)]
}
function removeLock(jid) {
  const d = _load()
  if (d[String(jid)]) { delete d[String(jid)]; _save(d); return true }
  return false
}
function listLocks() {
  const d = _load()
  return Object.entries(d).map(([jid, v]) => ({ jid, ...v }))
}

function renderKickMessage(lock, joinerJid) {
  const joiner = String(joinerJid || '').split('@')[0].split(':')[0]
  const body = String(lock.message || 'Hello World').replace(/"/g, '\\"')
  return [
    '```javascript',
    '> node lock.js',
    '',
    '> const access = false;',
    '> console.log("' + body + '");',
    body,
    '> if (!access) { throw new Error("LOCK_ACTIVE"); }',
    'Uncaught Error: LOCK_ACTIVE',
    '    at group.gate (lock.js:1:1)',
    '    at Object.onJoin (' + joiner + ')',
    '```',
    '',
    '🚫 *ACCESS DENIED*',
    '> user: @' + joiner,
    '> reason: GROUP_LOCKED',
    '> status: HALT — re-entry impossible'
  ].join('\n')
}

async function enforceJoin(sock, update) {
  try {
    const { id, participants, action } = update || {}
    if (!id || action !== 'add' || !Array.isArray(participants)) return
    if (!isLocked(id)) return
    const lock = getLock(id)
    if (!lock) return
    for (const p of participants) {
      const jid = typeof p === 'string' ? p : (p && (p.id || p.jid)) || ''
      if (!jid) continue
      try {
        await sock.sendMessage(id, { text: renderKickMessage(lock, jid), mentions: [jid] })
        await new Promise(r => setTimeout(r, 800))
        await sock.groupParticipantsUpdate(id, [jid], 'remove')
        console.log('[GCLOCK] kicked ' + jid + ' from ' + id)
      } catch (e) {
        console.log('[GCLOCK] kick err:', e.message)
      }
    }
  } catch (e) {
    console.log('[GCLOCK] enforceJoin err:', e.message)
  }
}

module.exports = { isLocked, getLock, setLock, removeLock, listLocks, enforceJoin, renderKickMessage }
