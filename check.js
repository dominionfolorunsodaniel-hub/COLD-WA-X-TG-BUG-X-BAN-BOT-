'use strict'
const fs = require('fs')
const path = require('path')
const cp = require('child_process')
const ROOT = process.cwd()

let fail = 0, warn = 0, ok = 0
const F = m => { console.log('❌ FAIL ' + m); fail++ }
const W = m => { console.log('⚠️  WARN ' + m); warn++ }
const O = m => { console.log('✅ OK   ' + m); ok++ }
const H = m => console.log('\n─── ' + m + ' ───')

// 1. FILES EXIST
H('FILES')
const required = [
  'index.js', 'daniel.js', 'bughub.js', 'multivector.js', 'demon-payloads.js',
  'bughard.js', 'extras.js', 'utils.js', 'owner_tools.js', 'menu_v2.js',
  'downloads.js', 'ai_cmds.js', 'econ_utils.js', 'config.js', 'package.json',
  '.env', 'premium.json', 'owner.json', 'bug-modes.json', 'changelog.json',
]
const optional = [
  'user-daily.json', 'streaks.json', 'referrals.json', 'schedules.json',
  'webhooks.json', 'economy.json', 'antibug.json', 'cooldowns.json',
  'safe-mode.json', 'sudo.json',
]
for (const f of required) {
  if (fs.existsSync(path.join(ROOT, f))) O(f)
  else F(f + ' MISSING')
}
for (const f of optional) {
  if (fs.existsSync(path.join(ROOT, f))) O(f + ' (optional)')
  else W(f + ' missing (will auto-create)')
}

// 2. SYNTAX CHECK
H('SYNTAX')
const jsFiles = ['index.js', 'daniel.js', 'bughub.js', 'multivector.js', 'demon-payloads.js',
  'bughard.js', 'extras.js', 'utils.js', 'owner_tools.js', 'menu_v2.js',
  'downloads.js', 'ai_cmds.js', 'econ_utils.js', 'config.js']
for (const f of jsFiles) {
  const p = path.join(ROOT, f)
  if (!fs.existsSync(p)) continue
  try {
    cp.execSync('node -c "' + p + '"', { stdio: 'pipe' })
    O(f + ' syntax')
  } catch (e) {
    F(f + ' SYNTAX ERROR: ' + ((e.stderr || '').toString().trim().split('\n')[0] || e.message))
  }
}

// 3. MODULE LOADS
H('MODULE LOADS')
const loadTests = [
  ['bughub',        () => require('./bughub')],
  ['multivector',   () => require('./multivector')],
  ['demon-payloads',() => require('./demon-payloads')(() => null)],
  ['bughard',       () => require('./bughard')],
  ['extras',        () => require('./extras')],
  ['utils',         () => require('./utils')],
  ['owner_tools',   () => require('./owner_tools')],
  ['menu_v2',       () => require('./menu_v2')],
  ['downloads',     () => require('./downloads')],
  ['ai_cmds',       () => require('./ai_cmds')],
  ['econ_utils',    () => require('./econ_utils')],
]
for (const [name, fn] of loadTests) {
  try { fn(); O(name + ' loads') }
  catch (e) { F(name + ' load failed: ' + e.message) }
}

// 4. EXPORTS CHECK
H('EXPORTS')
try {
  const b = require('./bughub')
  for (const k of ['BUGS','TIER_COOLDOWN','getUserTier','canUseBug','markFired','getMaxRuntimeMs'])
    if (b[k] !== undefined) O('bughub.' + k); else F('bughub.' + k + ' missing')
} catch (e) { F('bughub exports: ' + e.message) }
try {
  const mv = require('./multivector')
  for (const k of ['MULTI','fireMulti','fireMultiWithRetry','isTargetStillUp','getMode'])
    if (mv[k] !== undefined) O('multivector.' + k); else F('multivector.' + k + ' missing')
} catch (e) { F('multivector exports: ' + e.message) }
try {
  const x = require('./extras')
  for (const k of ['handle','startScheduler','startWebhooks','checkDaily','bumpDaily'])
    if (x[k] !== undefined) O('extras.' + k); else F('extras.' + k + ' missing')
} catch (e) { F('extras exports: ' + e.message) }

// 5. ALIAS RESOLUTION
H('PAYLOAD ALIASES')
try {
  const P = require('./demon-payloads')(() => null)
  const mv = require('./multivector')
  const needed = new Set()
  for (const arr of Object.values(mv.MULTI)) arr.forEach(v => needed.add('demon.' + v))
  for (const arr of Object.values(mv.EXTRA_VECTORS || {})) arr.forEach(v => needed.add('demon.' + v))
  const miss = [...needed].filter(a => !P.PAYLOAD_ALIASES[a] && !P.DOUBLE_PAIRS[a])
  if (miss.length === 0) O('all ' + needed.size + ' aliases resolved')
  else { F(miss.length + ' missing aliases: ' + miss.slice(0, 5).join(', ')); }
} catch (e) { F('alias check: ' + e.message) }

// 6. TIER SYSTEM
H('TIER SYSTEM')
try {
  const b = require('./bughub')
  const ownerId = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'owner.json'), 'utf8'))[0] } catch { return null } })()
  if (ownerId) {
    const t = b.getUserTier(ownerId)
    if (t === 'god') O('owner tier = god')
    else F('owner tier = ' + t + ' (expected god)')
  }
  const freeT = b.getUserTier('99999999999999')
  if (freeT === 'free') O('unknown number tier = free')
  else F('unknown tier = ' + freeT + ' (expected free)')
} catch (e) { F('tier check: ' + e.message) }

// 7. DEPENDENCIES
H('DEPENDENCIES')
const npmDeps = (() => { try { return Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).dependencies || {}) } catch { return [] } })()
for (const d of npmDeps) {
  try { require.resolve(d); O('npm: ' + d) }
  catch (e) { F('npm MISSING: ' + d) }
}
const bins = ['node', 'ffmpeg', 'yt-dlp']
for (const bin of bins) {
  try { cp.execSync('command -v ' + bin, { stdio: 'pipe' }); O('bin: ' + bin) }
  catch (e) { W('bin MISSING: ' + bin + (bin === 'ffmpeg' || bin === 'yt-dlp' ? ' — run: pkg install -y ' + bin : '')) }
}

// 8. JSON VALIDITY
H('JSON VALIDITY')
const jsonFiles = ['premium.json','owner.json','sudo.json','bug-modes.json','changelog.json',
  'user-daily.json','streaks.json','referrals.json','schedules.json','webhooks.json',
  'economy.json','antibug.json','cooldowns.json','safe-mode.json']
for (const f of jsonFiles) {
  const p = path.join(ROOT, f)
  if (!fs.existsSync(p)) continue
  try { JSON.parse(fs.readFileSync(p, 'utf8')); O(f) }
  catch (e) { F(f + ' invalid JSON: ' + e.message) }
}

// 9. ENV VARS
H('.ENV')
try {
  const env = fs.readFileSync(path.join(ROOT, '.env'), 'utf8')
  const checks = ['TELEGRAM_TOKEN=', 'OWNER_ID=', 'SUPPORT_BOT_TOKEN=']
  for (const c of checks) {
    if (env.includes(c)) O(c.replace('=', '') + ' present')
    else W(c.replace('=', '') + ' missing from .env')
  }
} catch (e) { F('.env read: ' + e.message) }

// 10. LOG ERRORS
H('LAST LOG ERRORS')
try {
  const logPath = path.join(ROOT, 'run.log')
  if (fs.existsSync(logPath)) {
    const lines = fs.readFileSync(logPath, 'utf8').split('\n')
    const errors = lines.filter(l => /error|err:|fail|cannot|missing|unhandled|uncaught|refused|ENOENT/i.test(l) && !/restart fail:/i.test(l))
    const last10 = errors.slice(-10)
    if (last10.length === 0) O('no recent errors in run.log')
    else {
      W(last10.length + ' recent error(s) in run.log:')
      for (const l of last10) console.log('    ' + l.slice(0, 140))
    }
  } else W('run.log not found')
} catch (e) { W('log check: ' + e.message) }

// 11. RUNNING PROCESS
H('PROCESS')
try {
  const out = cp.execSync('ps aux | grep "node index.js" | grep -v grep', { stdio: 'pipe' }).toString().trim()
  if (out) {
    const lines = out.split('\n').filter(Boolean)
    if (lines.length === 1) O('1 node process running')
    else { W(lines.length + ' node index.js processes running — should be 1'); for (const l of lines) console.log('    ' + l.slice(0, 100)) }
  } else { W('no node index.js running') }
} catch { W('no node index.js running') }

// 12. COMMAND COUNT
H('COMMAND COUNT')
try {
  const src = fs.readFileSync(path.join(ROOT, 'daniel.js'), 'utf8')
  const re = /case\s+["']([a-zA-Z0-9_-]+)["']\s*:/g
  const set = new Set(); let m
  while ((m = re.exec(src))) set.add(m[1])
  O(set.size + ' switch cases in daniel.js')
} catch (e) { W('cmd count: ' + e.message) }

// SUMMARY
console.log('\n══════════════════════════════════════')
console.log('  SUMMARY:  ✅ ' + ok + '  ⚠️  ' + warn + '  ❌ ' + fail)
console.log('══════════════════════════════════════')
if (fail === 0) console.log('\n🎉 ALL GOOD — bot is healthy')
else console.log('\n⚠️  FIX THE FAILURES ABOVE')
process.exit(fail > 0 ? 1 : 0)
