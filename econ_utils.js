'use strict'
const fs = require('fs'), path = require('path')
const ECON = path.join(__dirname, 'economy.json')
function _r() { try { return JSON.parse(fs.readFileSync(ECON, 'utf8')) || {} } catch { return {} } }
function _w(d) { try { fs.writeFileSync(ECON, JSON.stringify(d, null, 2)) } catch {} }
function _id(u) { return String(u || '').replace(/@.*$/, '') }
function _today() { return new Date().toISOString().slice(0, 10) }

async function cmdDaily(ctx) {
  const id = _id(ctx.cleanSender)
  const db = _r()
  const e = db[id] || { balance: 0, lastDaily: null, streak: 0 }
  const today = _today()
  if (e.lastDaily === today) return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ already claimed today. come back tomorrow.\n💰 balance: ' + e.balance }, { quoted: ctx.msg })
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
  e.streak = e.lastDaily === yest ? (e.streak || 0) + 1 : 1
  const reward = 100 + Math.min(e.streak, 7) * 20
  e.balance = (e.balance || 0) + reward
  e.lastDaily = today
  db[id] = e
  _w(db)
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ DAILY\n\n💵 +' + reward + ' coins\n🔥 streak: ' + e.streak + '\n💰 balance: ' + e.balance }, { quoted: ctx.msg })
}

async function cmdBalance(ctx) {
  const id = _id(ctx.cleanSender)
  const e = _r()[id] || { balance: 0, streak: 0 }
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ BALANCE\n\n💰 ' + (e.balance || 0) + ' coins\n🔥 streak: ' + (e.streak || 0) }, { quoted: ctx.msg })
}

async function cmdBaltop(ctx) {
  const db = _r()
  const top = Object.entries(db).sort((a, b) => (b[1].balance || 0) - (a[1].balance || 0)).slice(0, 10)
  if (!top.length) return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ no economy data yet' }, { quoted: ctx.msg })
  const lines = top.map(([id, e], i) => '  ' + (i + 1) + '. ' + id + ' — ' + (e.balance || 0)).join('\n')
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ COIN LEADERBOARD\n\n' + lines }, { quoted: ctx.msg })
}

async function cmdWeather(ctx, args) {
  const city = args.join(' ')
  if (!city) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .weather <city>' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const res = await axios.get('https://wttr.in/' + encodeURIComponent(city) + '?format=j1', { timeout: 12000 })
    const c = res.data.current_condition[0]
    await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ WEATHER · ' + city + '\n\n🌡 ' + c.temp_C + '°C (feels ' + c.FeelsLikeC + '°C)\n💨 wind ' + c.windspeedKmph + ' km/h\n💧 humidity ' + c.humidity + '%\n🌤 ' + c.weatherDesc[0].value }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdWiki(ctx, args) {
  const q = args.join(' ')
  if (!q) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .wiki <topic>' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const res = await axios.get('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(q), { timeout: 10000 })
    if (res.data.type === 'disambiguation') throw new Error('too vague — try more specific')
    await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ WIKI · ' + res.data.title + '\n\n' + (res.data.extract || '') }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdDefine(ctx, args) {
  const word = args[0]
  if (!word) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .define <word>' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const res = await axios.get('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word), { timeout: 10000 })
    const d = res.data[0]
    const first = d.meanings[0]?.definitions?.[0]?.definition || ''
    await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ DEFINE · ' + d.word + '\n' + (d.phonetic || '') + '\n\n' + first }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdShort(ctx, args) {
  const url = args[0]
  if (!url || !/^https?:\/\//.test(url)) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .short <url>' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const res = await axios.get('https://tinyurl.com/api-create.php?url=' + encodeURIComponent(url), { timeout: 10000 })
    await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ SHORT\n' + res.data }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdAutostatus(ctx, args) {
  if (!ctx.isUserOwner && !ctx.isUserSudo) return await ctx.daddyshy.sendMessage(ctx.from, { text: 'owner only.' }, { quoted: ctx.msg })
  const s = (args[0] || '').toLowerCase()
  if (s === 'on') { global.__autostatus = true }
  else if (s === 'off') { global.__autostatus = false }
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ AUTO-STATUS · ' + (global.__autostatus ? 'ON' : 'OFF') }, { quoted: ctx.msg })
}

async function handle(command, args, ctx) {
  if (!command || !ctx || !ctx.daddyshy) return false
  const c = String(command).toLowerCase()
  try {
    if (c === 'daily') { await cmdDaily(ctx); return true }
    if (c === 'balance' || c === 'bal' || c === 'coins') { await cmdBalance(ctx); return true }
    if (c === 'baltop' || c === 'econtop') { await cmdBaltop(ctx); return true }
    if (c === 'weather' || c === 'w') { await cmdWeather(ctx, args); return true }
    if (c === 'wiki' || c === 'wikipedia') { await cmdWiki(ctx, args); return true }
    if (c === 'define' || c === 'dict') { await cmdDefine(ctx, args); return true }
    if (c === 'short' || c === 'tiny') { await cmdShort(ctx, args); return true }
    if (c === 'autostatus') { await cmdAutostatus(ctx, args); return true }
  } catch (e) {
    console.error('[econ_utils] ' + c + ':', e.message)
    try { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) } catch {}
    return true
  }
  return false
}
module.exports = { handle }
