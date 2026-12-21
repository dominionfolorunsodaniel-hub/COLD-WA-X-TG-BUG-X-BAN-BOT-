'use strict'
const fs = require('fs')
const path = require('path')
const SEEN_FILE = path.join(__dirname, 'seen-users.json')

function load() { try { return JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8')) || {} } catch { return {} } }
function save(d) { try { fs.writeFileSync(SEEN_FILE, JSON.stringify(d, null, 2)) } catch {} }

function checkNew(msg) {
  const id = String(msg.from.id)
  const db = load()
  if (db[id]) return null
  const rec = {
    id,
    username: msg.from.username || null,
    firstName: msg.from.first_name || null,
    lastName: msg.from.last_name || null,
    language: msg.from.language_code || null,
    firstSeen: Date.now(),
  }
  db[id] = rec
  save(db)
  return rec
}

function formatUser(rec) {
  const name = [rec.firstName, rec.lastName].filter(Boolean).join(' ') || 'Unknown'
  return '👤 ' + name +
    '\n🆔 ' + rec.id +
    '\n🔗 ' + (rec.username ? '@' + rec.username : 'no username') +
    '\n🌐 ' + (rec.language || 'unknown')
}

function count() { return Object.keys(load()).length }

function listAll() {
  const db = load()
  return Object.values(db).sort((a, b) => b.firstSeen - a.firstSeen)
}

module.exports = { checkNew, formatUser, count, listAll }
