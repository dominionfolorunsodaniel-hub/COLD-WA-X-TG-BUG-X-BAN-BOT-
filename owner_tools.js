'use strict'
const fs = require('fs')
const path = require('path')
const cp = require('child_process')

function _isOwner(ctx) { return ctx.isUserOwner || ctx.isUserSudo }

async function cmdStats(ctx) {
  if (!_isOwner(ctx)) return await ctx.daddyshy.sendMessage(ctx.from, { text: 'owner only.' }, { quoted: ctx.msg })
  const prem = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'premium.json'), 'utf8')) || {} } catch { return {} } })()
  const tiers = { free: 0, pro: 0, elite: 0, reseller: 0, god: 0 }
  for (const u of Object.values(prem)) {
    const t = (u.tier || u.plan || 'free').toLowerCase()
    if (t === 'permanent') tiers.god++
    else if (tiers[t] !== undefined) tiers[t]++
  }
  const daily = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'user-daily.json'), 'utf8')) || {} } catch { return {} } })()
  const today = new Date().toISOString().slice(0, 10)
  const firesToday = Object.values(daily).filter(e => e.day === today).reduce((s, e) => s + (e.count || 0), 0)
  const up = process.uptime()
  const h = Math.floor(up / 3600), m = Math.floor((up % 3600) / 60)
  const mem = process.memoryUsage()
  const memMB = (mem.rss / 1024 / 1024).toFixed(1)
  const sessions = (() => { try { return fs.readdirSync(path.join(__dirname, 'sessions')).length } catch { return 0 } })()

  const text = '⛧═══════════════════════⛧\n  ⚙️ SYSTEM STATS\n⛧═══════════════════════⛧\n\n'
    + '⏱ UPTIME: ' + h + 'h ' + m + 'm\n'
    + '💾 RAM: ' + memMB + ' MB\n'
    + '👥 SESSIONS: ' + sessions + '\n'
    + '🔥 FIRES TODAY: ' + firesToday + '\n\n'
    + '👑 TIERS\n'
    + '  🆓 FREE: ' + tiers.free + '\n'
    + '  ⚡ PRO: ' + tiers.pro + '\n'
    + '  🔥 ELITE: ' + tiers.elite + '\n'
    + '  💀 RESELLER: ' + tiers.reseller + '\n'
    + '  ⛧ GOD: ' + tiers.god + '\n\n'
    + '👤 USERS: ' + Object.keys(prem).length + '\n'
    + '⛧═══════════════════════⛧'
  return await ctx.daddyshy.sendMessage(ctx.from, { text }, { quoted: ctx.msg })
}

async function cmdHealth(ctx) {
  const sock = ctx.daddyshy
  const health = {
    uptime: Math.floor(process.uptime()) + 's',
    rss: (process.memoryUsage().rss / 1024 / 1024).toFixed(1) + 'MB',
    heap: (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1) + 'MB',
    wsState: sock?.ws?.readyState,
    socketConnected: !!sock?.user,
    sessions: (() => { try { return fs.readdirSync(path.join(__dirname, 'sessions')).length } catch { return 0 } })(),
    pid: process.pid,
    node: process.version,
  }
  return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ HEALTH\n```' + JSON.stringify(health, null, 2) + '```' }, { quoted: ctx.msg })
}

async function cmdLogs(ctx, args) {
  if (!_isOwner(ctx)) return await ctx.daddyshy.sendMessage(ctx.from, { text: 'owner only.' }, { quoted: ctx.msg })
  const n = parseInt(args[0], 10) || 30
  const logPath = path.join(__dirname, 'run.log')
  if (!fs.existsSync(logPath)) return await ctx.daddyshy.sendMessage(ctx.from, { text: 'no run.log' }, { quoted: ctx.msg })
  try {
    const lines = fs.readFileSync(logPath, 'utf8').split('\n').slice(-n).join('\n')
    return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ LAST ' + n + ' LOG LINES\n```' + lines.slice(-3500) + '```' }, { quoted: ctx.msg })
  } catch (e) { return await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdRestart(ctx) {
  if (!_isOwner(ctx)) return await ctx.daddyshy.sendMessage(ctx.from, { text: 'owner only.' }, { quoted: ctx.msg })
  await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ restarting...' }, { quoted: ctx.msg })
  setTimeout(() => { process.exit(0) }, 1500)
}

async function cmdBroadcast(ctx, args) {
  if (!_isOwner(ctx)) return await ctx.daddyshy.sendMessage(ctx.from, { text: 'owner only.' }, { quoted: ctx.msg })
  const text = args.join(' ')
  if (!text) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .broadcast <message>' }, { quoted: ctx.msg })
  const prem = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'premium.json'), 'utf8')) || {} } catch { return {} } })()
  const daily = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'user-daily.json'), 'utf8')) || {} } catch { return {} } })()
  const users = new Set([...Object.keys(prem), ...Object.keys(daily)])
  let ok = 0, fail = 0
  await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ broadcasting to ' + users.size + ' users...' }, { quoted: ctx.msg })
  for (const u of users) {
    const jid = String(u).includes('@') ? u : String(u).replace(/\D/g, '') + '@s.whatsapp.net'
    try { await ctx.daddyshy.sendMessage(jid, { text: '⛧ ANNOUNCEMENT\n\n' + text }); ok++ }
    catch (e) { fail++ }
    await new Promise(r => setTimeout(r, 800))
  }
  await ctx.daddyshy.sendMessage(ctx.from, { text: '✅ broadcast done\nok: ' + ok + ' · fail: ' + fail }, { quoted: ctx.msg })
}

async function cmdBackup(ctx) {
  if (!_isOwner(ctx)) return await ctx.daddyshy.sendMessage(ctx.from, { text: 'owner only.' }, { quoted: ctx.msg })
  try {
    const tmp = path.join(__dirname, 'backup_' + Date.now() + '.tar.gz')
    const files = ['premium.json', 'owner.json', 'sudo.json', 'changelog.json', 'bug-modes.json', 'antibug.json', 'config.js', '.env']
    const existing = files.filter(f => fs.existsSync(path.join(__dirname, f)))
    cp.execSync('tar czf "' + tmp + '" ' + existing.map(f => '"' + f + '"').join(' ') + ' 2>/dev/null', { cwd: __dirname })
    await ctx.daddyshy.sendMessage(ctx.from, { document: fs.readFileSync(tmp), mimetype: 'application/gzip', fileName: path.basename(tmp), caption: '⛧ backup (' + existing.length + ' files)' }, { quoted: ctx.msg })
    try { fs.unlinkSync(tmp) } catch {}
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdReconnect(ctx) {
  if (!_isOwner(ctx)) return await ctx.daddyshy.sendMessage(ctx.from, { text: 'owner only.' }, { quoted: ctx.msg })
  try {
    const sock = ctx.daddyshy
    if (typeof sock.end === 'function') {
      await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ closing socket...' }, { quoted: ctx.msg })
      sock.end(new Error('manual reconnect'))
    } else {
      await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ socket has no .end()' }, { quoted: ctx.msg })
    }
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function handle(command, args, ctx) {
  if (!command || !ctx || !ctx.daddyshy) return false
  const c = String(command).toLowerCase()
  try {
    if (c === 'stats' || c === 'globalstats' || c === 'sysstats') { await cmdStats(ctx); return true }
    if (c === 'health') { await cmdHealth(ctx); return true }
    if (c === 'logs') { await cmdLogs(ctx, args); return true }
    if (c === 'restart') { await cmdRestart(ctx); return true }
    if (c === 'broadcast' || c === 'bc') { await cmdBroadcast(ctx, args); return true }
    if (c === 'backup') { await cmdBackup(ctx); return true }
    if (c === 'reconnect') { await cmdReconnect(ctx); return true }
  } catch (e) {
    console.error('[owner] ' + c + ':', e.message)
    try { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) } catch {}
    return true
  }
  return false
}

module.exports = { handle }
