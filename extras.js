'use strict'
const fs = require('fs')
const path = require('path')

const FILES = {
  daily:     path.join(__dirname, 'user-daily.json'),
  streaks:   path.join(__dirname, 'streaks.json'),
  referrals: path.join(__dirname, 'referrals.json'),
  schedules: path.join(__dirname, 'schedules.json'),
  webhooks:  path.join(__dirname, 'webhooks.json'),
  changelog: path.join(__dirname, 'changelog.json'),
}

function _read(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return def } }
function _write(f, d) { try { fs.writeFileSync(f, JSON.stringify(d, null, 2)) } catch (e) { console.error('[extras] write:', e.message) } }
function _digits(s) { return String(s || '').replace(/\D/g, '') }
function _numId(u) { return _digits(u) || String(u).replace(/@.*$/, '') }
function _today() { return new Date().toISOString().slice(0, 10) }
function _dayStamp(ts) { return new Date(ts).toISOString().slice(0, 10) }
function _tier(u) { try { return require('./bughub').getUserTier(u) } catch { return 'free' } }

const PAYMENT = {
  bank: 'Moniepoint',
  account: '8100481004',
  name: 'Daniel Dominion Folorunso',
  auto: 'coming soon',
  contact: '@COLDFX26',
}

const PRICES = {
  pro:      { ngn: '3,000',  period: 'month',    usd: '$2' },
  elite:    { ngn: '8,000',  period: 'month',    usd: '$5' },
  reseller: { ngn: '15,000', period: 'month',    usd: '$10' },
  god:      { ngn: '20,000', period: 'lifetime', usd: '$12' },
}

const DAILY_CAP = { free: 3, pro: 15, elite: 60, reseller: Infinity, god: Infinity }

function checkDaily(userId, tier) {
  const t = tier || _tier(userId)
  const cap = DAILY_CAP[t] !== undefined ? DAILY_CAP[t] : 3
  if (!isFinite(cap)) return { ok: true, used: 0, cap: Infinity }
  const db = _read(FILES.daily, {})
  const id = _numId(userId)
  const today = _today()
  const e = db[id] || { day: today, count: 0 }
  const used = e.day === today ? e.count : 0
  if (used >= cap) return { ok: false, used, cap, reason: `⛔ daily cap (${used}/${cap}) reached — .upgrade for more` }
  return { ok: true, used, cap }
}

function bumpDaily(userId) {
  const db = _read(FILES.daily, {})
  const id = _numId(userId)
  const today = _today()
  const e = db[id] || { day: today, count: 0 }
  if (e.day !== today) { e.day = today; e.count = 0 }
  e.count += 1
  db[id] = e
  _write(FILES.daily, db)
}

function getDailyStats(userId) {
  const t = _tier(userId)
  const cap = DAILY_CAP[t] !== undefined ? DAILY_CAP[t] : 3
  const db = _read(FILES.daily, {})
  const id = _numId(userId)
  const today = _today()
  const e = db[id] || { day: today, count: 0 }
  return { used: e.day === today ? e.count : 0, cap }
}

function checkStreak(userId) {
  const db = _read(FILES.streaks, {})
  const id = _numId(userId)
  const today = _today()
  const yest = _dayStamp(Date.now() - 86400000)
  const s = db[id] || { day: null, count: 0, best: 0 }
  if (s.day === today) return { already: true, count: s.count, best: s.best }
  if (s.day === yest) s.count += 1
  else s.count = 1
  s.day = today
  s.best = Math.max(s.best, s.count)
  db[id] = s
  _write(FILES.streaks, db)
  return { already: false, count: s.count, best: s.best }
}

function getStreak(userId) {
  const db = _read(FILES.streaks, {})
  const id = _numId(userId)
  const s = db[id]
  if (!s) return { count: 0, best: 0 }
  const today = _today()
  const yest = _dayStamp(Date.now() - 86400000)
  if (s.day !== today && s.day !== yest) return { count: 0, best: s.best, broken: true }
  return { count: s.count, best: s.best }
}

function getRefCode(userId) {
  const id = _numId(userId)
  return 'REF-' + id.slice(-4) + '-' + Buffer.from(id).toString('hex').slice(0, 4).toUpperCase()
}

function registerRef(refByUserId, newUserId) {
  const refBy = _numId(refByUserId)
  const newId = _numId(newUserId)
  if (!refBy || !newId || refBy === newId) return
  const db = _read(FILES.referrals, {})
  if (!db[newId]) {
    db[newId] = { refBy, registeredAt: Date.now() }
    _write(FILES.referrals, db)
  }
}

function getRefStats(userId) {
  const db = _read(FILES.referrals, {})
  const id = _numId(userId)
  const referred = Object.entries(db).filter(([, v]) => v.refBy === id).map(([k]) => k)
  return { total: referred.length, referred }
}

function getRefLeaderboard(limit) {
  const db = _read(FILES.referrals, {})
  const counts = {}
  for (const v of Object.values(db)) counts[v.refBy] = (counts[v.refBy] || 0) + 1
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, limit || 10)
}


let _schedStarted = false, _schedSock = null
function _scheduleLoop() {
  const db = _read(FILES.schedules, {})
  const now = Date.now()
  let changed = false
  for (const [id, s] of Object.entries(db)) {
    if (s.done) continue
    if (s.runAt <= now && _schedSock) {
      (async () => {
        try { await require('./multivector').fireMultiWithRetry(_schedSock, s.command, [s.target], s.msg || {}) }
        catch (e) { console.error('[scheduler]', e.message) }
      })()
      s.done = true; s.firedAt = now; changed = true
    }
  }
  for (const [id, s] of Object.entries(db)) if (s.done && now - s.firedAt > 86400000) delete db[id]
  if (changed) _write(FILES.schedules, db)
}
function startScheduler(sock) {
  if (_schedStarted) return
  _schedStarted = true; _schedSock = sock
  setInterval(_scheduleLoop, 30000)
  console.log('[scheduler] started (30s)')
}

let _whStarted = false, _whSock = null
async function _webhookLoop() {
  const db = _read(FILES.webhooks, {})
  if (!Object.keys(db).length) return
  for (const [wid, w] of Object.entries(db)) {
    try {
      const up = await require('./multivector').isTargetStillUp(_whSock, w.target)
      const prev = w.lastStatus
      w.lastStatus = up ? 'up' : 'down'
      w.lastCheck = Date.now()
      if (prev === 'up' && !up && !w.notified) {
        try {
          await _whSock.sendMessage(w.notifyJid, {
            text: '⛧ WEBHOOK — TARGET DOWN\n\n• target: ' + w.target + '\n• command: ' + w.command + '\n• fired by: ' + w.owner + '\n• time: ' + new Date().toISOString()
          })
        } catch (e) {}
        w.notified = true
      }
    } catch (e) { console.error('[webhook]', e.message) }
  }
  _write(FILES.webhooks, db)
}
function startWebhooks(sock) {
  if (_whStarted) return
  _whStarted = true; _whSock = sock
  setInterval(_webhookLoop, 60000)
  console.log('[webhooks] started (60s)')
}

async function cmdUpgrade(ctx) {
  const tier = _tier(ctx.cleanSender)
  const text = `⛧═══════════════════════════════════⛧
  ⛥  𝐔 𝐏 𝐆 𝐑 𝐀 𝐃 𝐄  ⛥
⛧═══════════════════════════════════⛧

Your tier: *${tier.toUpperCase()}*

📦 *TIERS*

🆓 *FREE* — ₦0
 • 5m runtime per bug
 • 20m cooldown
 • 3 fires / day
 • basic bugs

⚡ *PRO* — ${PRICES.pro.ngn} NGN / ${PRICES.pro.period} (~${PRICES.pro.usd})
 • 15m runtime
 • 15m cooldown
 • 15 fires / day
 • + ghosttext · blank-list · call-bomb · sticker-bomb
 • .schedule · .webhook

🔥 *ELITE* — ${PRICES.elite.ngn} NGN / ${PRICES.elite.period} (~${PRICES.elite.usd})
 • 1h runtime
 • 10m cooldown
 • 60 fires / day
 • + all iOS bugs · dual-strike · triple-blast · null-bomb
 • .multi (5 targets at once)
 • .schedule · .webhook

💀 *RESELLER* — ${PRICES.reseller.ngn} NGN / ${PRICES.reseller.period} (~${PRICES.reseller.usd})
 • everything ELITE has
 • PERMANENT — no time cap
 • 5m cooldown

⛧ *GOD* — ${PRICES.god.ngn} NGN ${PRICES.god.period} (~${PRICES.god.usd})
 • everything RESELLER has
 • .android-perma · .ios-perma · .group-perma
 • .mega · .armageddon
 • no cooldown · no cap

────────────────────────────────────
💳 *PAYMENT (MANUAL)*

🏦 Bank: ${PAYMENT.bank}
💳 Account: ${PAYMENT.account}
👤 Name: ${PAYMENT.name}

*HOW TO UPGRADE:*
 1. Send the amount to the account above
 2. Message ${PAYMENT.contact} on Telegram with:
    • your WhatsApp number
    • the tier you want
    • payment screenshot
 3. Upgraded within 10–30 minutes

⚠️ Automatic payment: ${PAYMENT.auto}
   Currently manual only — message ${PAYMENT.contact}
⛧═══════════════════════════════════⛧`
  return await ctx.daddyshy.sendMessage(ctx.from, { text }, { quoted: ctx.msg })
}

async function cmdProfile(ctx) {
  const tier = _tier(ctx.cleanSender)
  const daily = getDailyStats(ctx.cleanSender)
  const streak = getStreak(ctx.cleanSender)
  const refs = getRefStats(ctx.cleanSender)
  const cdMap = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'cooldowns.json'), 'utf8')) } catch { return {} } })()
  const cdWait = (() => { try { return require('./bughub').TIER_COOLDOWN[tier] || 0 } catch { return 0 } })()
  const last = cdMap[String(ctx.cleanSender)] || 0
  const cdRemain = Math.max(0, (last + cdWait) - Date.now())
  const cdStr = cdRemain > 0 ? Math.ceil(cdRemain / 60000) + 'm' : 'ready'
  const icon = tier === 'god' ? '⛧' : tier === 'elite' ? '🔥' : tier === 'pro' ? '⚡' : tier === 'reseller' ? '💀' : '🆓'
  const text = `⛧═══════════════════════════⛧
  ${icon}  𝐏 𝐑 𝐎 𝐅 𝐈 𝐋 𝐄
⛧═══════════════════════════⛧
👤 ${ctx.pushName || 'anon'}

📊 *TIER* — ${tier.toUpperCase()}
🔥 *STREAK* — ${streak.count} day${streak.count === 1 ? '' : 's'} (best: ${streak.best})
⏱ *COOLDOWN* — ${cdStr}
🎯 *TODAY* — ${daily.used}/${isFinite(daily.cap) ? daily.cap : '∞'} fires
👥 *REFERRALS* — ${refs.total}

🔑 *Code:* \`${getRefCode(ctx.cleanSender)}\`

.help · .upgrade
⛧═══════════════════════════⛧`
  return await ctx.daddyshy.sendMessage(ctx.from, { text }, { quoted: ctx.msg })
}


async function cmdHelp(ctx, args) {
  const t = (args[0] || '').toLowerCase()
  const map = {
    'upgrade':      'Show tiers + prices + payment info.\nUsage: .upgrade',
    'profile':      'Your tier, streak, daily uses, referrals.\nUsage: .profile',
    'streak':       'Daily check-in. 7-day = 1 day PRO.\nUsage: .streak',
    'referral':     'Refer someone. 5 = 1 day PRO.\nUsage: .referral <number>',
    'schedule':     'Fire a command at a set time.\nTier: PRO+\nUsage: .schedule <num> <cmd> <HH:MM>',
    'multi':        'Fire same command on 2-5 targets.\nTier: ELITE+\nUsage: .multi <cmd> <num1,num2,num3>',
    'webhook':      'Ping you when target goes down.\nTier: PRO+\nUsage: .webhook <num> <cmd>',
    'android-bomb': 'Fires 5 android payloads. Mode: CLOSE. Tier: FREE.\nUsage: .android-bomb <num|reply>',
    'android-perma':'Permanent android loop. Restart phone to bypass. Tier: GOD ONLY.',
    'ios-crash':    'Fires 3 iOS payloads. Mode: CLOSE. Tier: ELITE.',
    'ios-perma':    'Permanent iOS loop. Restart phone to bypass. Tier: GOD ONLY.',
    'group-hijack': 'Fires 4 group payloads. Mode: CLOSE. Tier: GOD.',
    'group-perma':  'Permanent group loop. Restart phone to bypass. Tier: GOD ONLY.',
    'mega':         'Fires 4 mega payloads. Tier: GOD.',
    'armageddon':   'Full 10+ payload blast. Mode: HOME. Tier: GOD.',
    'modes':        'Lists every bug + its mode.',
    'probe':        'Check if a target is up or down.\nUsage: .probe <number>',
    'changelog':    'What has been built.',
    'gift':         'Gift premium to any number with custom days. Owner only.\nUsage: .gift <number> <days> | .gift <number> <tier> <days> | .gift <number> god',
    'ungift':       'Revoke premium from a number. Owner only.\nUsage: .ungift <number>',
  }
  if (t && map[t]) return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ *.' + t + '*\n\n' + map[t] }, { quoted: ctx.msg })
  const text = `⛧═════════════════════════════⛧
  ⛥  𝐇 𝐄 𝐋 𝐏  ⛥
⛧═════════════════════════════⛧

*BUGS (FREE)*
.android-bomb · .android-ghost · .blank-crash · .blank-freeze
.dm-close · .grp-close

*BUGS (PRO)*
.android-ghosttext · .blank-list · .sticker-bomb · .carousel · .call-bomb

*BUGS (ELITE)*
.ios-crash · .ios-delay · .ios-freeze · .ios-hollow · .ios-poll · .ios-vanish
.group-lock · .null-bomb · .dual-strike · .triple-blast

*BUGS (GOD)*
.group-hijack · .group-haunt · .group-crash · .mega · .armageddon

*PERMA (GOD ONLY)*
.android-perma · .ios-perma · .group-perma

*ACCOUNT*
.upgrade · .profile · .mytier · .streak · .referral · .changelog

*ADVANCED (PRO+ / ELITE+)*
.schedule · .multi · .webhook

*INFO*
.help <command> · .modes · .probe <num> · .ping

⛧═════════════════════════════⛧`
  return await ctx.daddyshy.sendMessage(ctx.from, { text }, { quoted: ctx.msg })
}

async function cmdStreak(ctx) {
  const res = checkStreak(ctx.cleanSender)
  if (res.already) return await ctx.daddyshy.sendMessage(ctx.from, { text: `⛧ STREAK — already checked in today\n🔥 ${res.count} day${res.count === 1 ? '' : 's'} (best: ${res.best})\nCome back tomorrow.` }, { quoted: ctx.msg })
  const reward = res.count >= 7 ? '🎁 7-day streak → contact ' + PAYMENT.contact + ' for 1 day PRO'
    : res.count >= 3 ? '⚡ 3-day streak — keep going!'
    : '🔥 keep going!'
  return await ctx.daddyshy.sendMessage(ctx.from, { text: `⛧ STREAK CHECK-IN\n🔥 ${res.count} day${res.count === 1 ? '' : 's'} (best: ${res.best})\n${reward}` }, { quoted: ctx.msg })
}

async function cmdReferral(ctx, args) {
  if (args[0]) {
    const target = _digits(args[0])
    if (!target) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .referral <number>' }, { quoted: ctx.msg })
    registerRef(ctx.cleanSender, target)
    const stats = getRefStats(ctx.cleanSender)
    return await ctx.daddyshy.sendMessage(ctx.from, { text: `⛧ REFERRAL REGISTERED\ntarget: ${target}\ntotal refs: ${stats.total}\n5 refs = 1 day PRO` }, { quoted: ctx.msg })
  }
  const stats = getRefStats(ctx.cleanSender)
  const code = getRefCode(ctx.cleanSender)
  return await ctx.daddyshy.sendMessage(ctx.from, { text: `⛧ YOUR REFERRALS\n\n🔑 code: \`${code}\`\n👥 total: ${stats.total}\n\nHow:\n • Friend sends .referral <your-number>\n • Or you send .referral <friend-number>\n\n5 refs → 1 day PRO\n10 refs → 3 days PRO\n25 refs → 1 week PRO` }, { quoted: ctx.msg })
}

async function cmdTopleaders(ctx) {
  const board = getRefLeaderboard(10)
  if (!board.length) return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ LEADERBOARD — no referrals yet' }, { quoted: ctx.msg })
  const lines = board.map(([id, n], i) => `  ${i + 1}. ${id} — ${n} refs`).join('\n')
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ TOP REFERRERS\n\n' + lines }, { quoted: ctx.msg })
}

async function cmdSchedule(ctx, args) {
  const tier = _tier(ctx.cleanSender)
  if (!['pro', 'elite', 'reseller', 'god'].includes(tier)) return await ctx.daddyshy.sendMessage(ctx.from, { text: '🔒 .schedule requires PRO+. See .upgrade' }, { quoted: ctx.msg })
  if (args.length < 3) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ usage: .schedule <num> <command> <HH:MM>\nEx: .schedule 234xxx android-bomb 03:00' }, { quoted: ctx.msg })
  const num = _digits(args[0])
  const cmd = args[1].toLowerCase()
  const [hh, mm] = args[2].split(':').map(n => parseInt(n, 10))
  if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ invalid time (24h HH:MM)' }, { quoted: ctx.msg })
  const next = new Date(); next.setHours(hh, mm, 0, 0)
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1)
  const db = _read(FILES.schedules, {})
  const id = 'sch' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
  db[id] = { id, target: num, command: cmd, runAt: next.getTime(), owner: _numId(ctx.cleanSender), createdAt: Date.now(), done: false }
  _write(FILES.schedules, db)
  return await ctx.daddyshy.sendMessage(ctx.from, { text: `⛧ SCHEDULED\nid: ${id}\ntarget: ${num}\ncommand: ${cmd}\nrun at: ${next.toISOString()}\n\nunschedule: .unschedule ${id}` }, { quoted: ctx.msg })
}

async function cmdSchedules(ctx) {
  const db = _read(FILES.schedules, {})
  const id = _numId(ctx.cleanSender)
  const mine = Object.values(db).filter(s => s.owner === id && !s.done)
  if (!mine.length) return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ SCHEDULES — none pending' }, { quoted: ctx.msg })
  const lines = mine.map(s => `  ${s.id} · ${s.command} → ${s.target} · ${new Date(s.runAt).toISOString()}`).join('\n')
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ YOUR SCHEDULES\n\n' + lines }, { quoted: ctx.msg })
}

async function cmdUnschedule(ctx, args) {
  const id = args[0]
  if (!id) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .unschedule <id>' }, { quoted: ctx.msg })
  const db = _read(FILES.schedules, {})
  if (!db[id]) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ not found' }, { quoted: ctx.msg })
  delete db[id]
  _write(FILES.schedules, db)
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '✅ unscheduled' }, { quoted: ctx.msg })
}

async function cmdMulti(ctx, args) {
  const tier = _tier(ctx.cleanSender)
  if (!['elite', 'reseller', 'god'].includes(tier)) return await ctx.daddyshy.sendMessage(ctx.from, { text: '🔒 .multi requires ELITE+. See .upgrade' }, { quoted: ctx.msg })
  if (args.length < 2) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ usage: .multi <command> <num1,num2,num3>' }, { quoted: ctx.msg })
  const cmd = args[0].toLowerCase()
  const targets = String(args[1] || '').split(/[,\s]+/).map(_digits).filter(t => t.length >= 8 && t.length <= 15)
  if (!targets.length) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ no valid targets' }, { quoted: ctx.msg })
  if (targets.length > 5) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ max 5 targets' }, { quoted: ctx.msg })
  await ctx.daddyshy.sendMessage(ctx.from, { text: `⛧ MULTI ${cmd.toUpperCase()} → ${targets.length} targets\n${targets.join(', ')}` }, { quoted: ctx.msg })
  ;(async () => {
    const mv = require('./multivector')
    for (const t of targets) {
      try { await mv.fireMultiWithRetry(ctx.daddyshy, cmd, [t], ctx.msg) } catch {}
      await new Promise(r => setTimeout(r, 1500))
    }
  })()
  return
}

async function cmdWebhook(ctx, args) {
  const tier = _tier(ctx.cleanSender)
  if (!['pro', 'elite', 'reseller', 'god'].includes(tier)) return await ctx.daddyshy.sendMessage(ctx.from, { text: '🔒 .webhook requires PRO+. See .upgrade' }, { quoted: ctx.msg })
  if (args.length < 2) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ usage: .webhook <num> <command>' }, { quoted: ctx.msg })
  const num = _digits(args[0])
  const cmd = args[1].toLowerCase()
  const db = _read(FILES.webhooks, {})
  const id = 'wh' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
  db[id] = { id, target: num, command: cmd, notifyJid: _numId(ctx.cleanSender) + '@s.whatsapp.net', owner: _numId(ctx.cleanSender), createdAt: Date.now(), lastStatus: 'up', notified: false }
  _write(FILES.webhooks, db)
  return await ctx.daddyshy.sendMessage(ctx.from, { text: `⛧ WEBHOOK REGISTERED\nid: ${id}\ntarget: ${num}\ncommand: ${cmd}\n\nWill ping you when target goes down.` }, { quoted: ctx.msg })
}

async function cmdWebhooks(ctx) {
  const db = _read(FILES.webhooks, {})
  const id = _numId(ctx.cleanSender)
  const mine = Object.values(db).filter(w => w.owner === id)
  if (!mine.length) return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ WEBHOOKS — none' }, { quoted: ctx.msg })
  const lines = mine.map(w => `  ${w.id} · ${w.command} → ${w.target} · ${w.lastStatus}${w.notified ? ' ✓notified' : ''}`).join('\n')
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ YOUR WEBHOOKS\n\n' + lines }, { quoted: ctx.msg })
}

async function cmdUnwebhook(ctx, args) {
  const id = args[0]
  if (!id) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .unwebhook <id>' }, { quoted: ctx.msg })
  const db = _read(FILES.webhooks, {})
  if (!db[id]) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ not found' }, { quoted: ctx.msg })
  delete db[id]
  _write(FILES.webhooks, db)
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '✅ removed' }, { quoted: ctx.msg })
}

async function cmdChangelog(ctx) {
  const db = _read(FILES.changelog, [])
  if (!db.length) return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ CHANGELOG — empty' }, { quoted: ctx.msg })
  const lines = db.slice().reverse().map(e => `⛧ *${e.version}* — ${e.date}\n${(e.changes || []).map(c => '  • ' + c).join('\n')}`).join('\n\n')
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ CHANGELOG\n\n' + lines }, { quoted: ctx.msg })
}

async function cmdGift(ctx, args) {
  if (!ctx.isUserOwner && !ctx.isUserSudo) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ Owner / sudo only.' }, { quoted: ctx.msg })
  if (!args || args.length < 2) return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ GIFT PREMIUM\n\nUsage:\n.gift <number> <days>          → PRO for N days\n.gift <number> <tier> <days>   → custom tier for N days\n.gift <number> god             → GOD permanent\n\nTiers: pro · elite · reseller · god\nDays: 1-3650\n\nExamples:\n.gift 2348012345678 7          → PRO 7 days\n.gift 2348012345678 elite 30   → ELITE 30 days\n.gift 2348012345678 god        → GOD forever' }, { quoted: ctx.msg })

  const target = _digits(args[0])
  if (!target || target.length < 8) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ invalid number' }, { quoted: ctx.msg })

  let tier = 'pro'
  let days = null

  if (args.length === 2) {
    const a1 = String(args[1]).toLowerCase()
    if (a1 === 'god' || a1 === 'permanent') {
      tier = 'god'
      days = null
    } else {
      const d = parseInt(args[1], 10)
      if (isNaN(d)) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ invalid days — use number 1-3650' }, { quoted: ctx.msg })
      days = d
    }
  } else if (args.length >= 3) {
    tier = String(args[1]).toLowerCase()
    if (tier === 'god' || tier === 'permanent') {
      tier = 'god'
      days = null
    } else {
      days = parseInt(args[2], 10)
    }
  }

  if (!['pro','elite','reseller','god'].includes(tier)) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ invalid tier — pro / elite / reseller / god' }, { quoted: ctx.msg })
  if (tier !== 'god') {
    if (!days || isNaN(days) || days < 1 || days > 3650) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ days must be 1-3650' }, { quoted: ctx.msg })
  }

  const now = Date.now()
  const expiresAt = tier === 'god' ? null : now + days * 86400000

  const premiumFile = path.join(__dirname, 'premium.json')
  const db = _read(premiumFile, {})
  const old = db[target]
  const planForFile = tier === 'god' ? 'permanent' : tier

  db[target] = {
    plan: planForFile,
    tier: tier,
    addedAt: old && old.addedAt ? old.addedAt : now,
    expiresAt: expiresAt,
    planName: tier.toUpperCase() + (tier === 'god' ? '' : ' · ' + days + 'd'),
    activatedAt: new Date().toISOString(),
    activatedBy: String(ctx.cleanSender || ''),
    gifted: true,
  }
  _write(premiumFile, db)

  try {
    const usersFile = path.join(__dirname, 'premium-users.json')
    let users = _read(usersFile, [])
    if (!Array.isArray(users)) users = []
    if (!users.includes(String(target))) users.push(String(target))
    _write(usersFile, users)
  } catch (e) {}

  const expStr = expiresAt ? new Date(expiresAt).toISOString().slice(0, 10) : 'never'
  const durStr = tier === 'god' ? 'permanent' : (days + ' day' + (days === 1 ? '' : 's'))

  await ctx.daddyshy.sendMessage(ctx.from, {
    text: '⛧ GIFT SENT\n\n🎁 Recipient: ' + target + '\n👑 Tier: ' + tier.toUpperCase() + '\n⏱ Duration: ' + durStr + '\n📅 Expires: ' + expStr + '\n\nThey can check .mytier'
  }, { quoted: ctx.msg })

  try {
    await ctx.daddyshy.sendMessage(target + '@s.whatsapp.net', {
      text: '⛧ YOU RECEIVED A GIFT\n\n🎁 Tier: ' + tier.toUpperCase() + '\n⏱ ' + durStr + '\n📅 Expires: ' + expStr + '\n\nCheck .mytier to confirm. Enjoy!'
    })
  } catch (e) {}
}

async function cmdUngift(ctx, args) {
  if (!ctx.isUserOwner && !ctx.isUserSudo) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ Owner / sudo only.' }, { quoted: ctx.msg })
  const target = _digits(args && args[0])
  if (!target) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .ungift <number>' }, { quoted: ctx.msg })

  const premiumFile = path.join(__dirname, 'premium.json')
  const db = _read(premiumFile, {})
  if (!db[target]) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ ' + target + ' not in premium' }, { quoted: ctx.msg })
  const old = db[target]
  delete db[target]
  _write(premiumFile, db)

  try {
    const usersFile = path.join(__dirname, 'premium-users.json')
    let users = _read(usersFile, [])
    if (Array.isArray(users)) {
      users = users.filter(u => String(u) !== String(target))
      _write(usersFile, users)
    }
  } catch (e) {}

  await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ GIFT REVOKED\n\n🎁 ' + target + '\n👑 was: ' + ((old.tier || old.plan || 'unknown') + '').toUpperCase() + '\n\nNow on FREE.' }, { quoted: ctx.msg })
}

async function handle(command, args, ctx) {
  if (!command || !ctx || !ctx.daddyshy) return false
  const c = String(command).toLowerCase()
  try {
    if (c === 'upgrade' || c === 'plans' || c === 'pricing' || c === 'buy' || c === 'premium') { await cmdUpgrade(ctx); return true }
    if (c === 'profile' || c === 'me' || c === 'mystats') { await cmdProfile(ctx); return true }
    if (c === 'help' || c === 'usage') { await cmdHelp(ctx, args); return true }
    if (c === 'streak' || c === 'daily' || c === 'checkin') { await cmdStreak(ctx); return true }
    if (c === 'referral' || c === 'myref' || c === 'myreferral') { await cmdReferral(ctx, args); return true }
    if (c === 'topleaders' || c === 'topref') { await cmdTopleaders(ctx); return true }
    if (c === 'schedule') { await cmdSchedule(ctx, args); return true }
    if (c === 'schedules') { await cmdSchedules(ctx); return true }
    if (c === 'unschedule') { await cmdUnschedule(ctx, args); return true }
    if (c === 'multi') { await cmdMulti(ctx, args); return true }
    if (c === 'webhook') { await cmdWebhook(ctx, args); return true }
    if (c === 'webhooks') { await cmdWebhooks(ctx); return true }
    if (c === 'unwebhook') { await cmdUnwebhook(ctx, args); return true }
    if (c === 'gift' || c === 'give') { await cmdGift(ctx, args); return true }
    if (c === 'ungift') { await cmdUngift(ctx, args); return true }
    if (c === 'changelog' || c === 'updates' || c === 'version') { await cmdChangelog(ctx); return true }
  } catch (e) {
    console.error('[extras] handle ' + c + ':', e.message)
    try { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) } catch {}
    return true
  }
  return false
}

module.exports = {
  handle, startScheduler, startWebhooks, cmdGift, cmdUngift,
  checkDaily, bumpDaily, getDailyStats,
  getStreak, getRefStats, getRefCode, registerRef,
  DAILY_CAP, PAYMENT, PRICES,
}
