'use strict'
const fs = require('fs')
const path = require('path')
const cp = require('child_process')

const REPO_DIR = __dirname
const INTERVAL_MS = 5 * 60 * 1000
const INITIAL_DELAY = 30 * 1000

// State files worth syncing back to GitHub
const STATE_FILES = [
  'premium.json',
  'owner.json',
  'sudo.json',
  'user-daily.json',
  'streaks.json',
  'referrals.json',
  'seen-users.json',
  'schedules.json',
  'webhooks.json',
  'economy.json',
  'cooldowns.json',
  'antibug.json',
  'safe-mode.json',
  'bug-modes.json',
  'changelog.json',
]

let _timer = null
let _running = false
let _lastLog = 0

function log(msg) {
  const now = Date.now()
  // throttle logs so crash-loop doesn't spam
  if (now - _lastLog < 10000 && !msg.includes('FAIL')) return
  _lastLog = now
  console.log('[sync] ' + msg)
}

function git(args, opts = {}) {
  try {
    return cp.execSync('git ' + args, {
      cwd: REPO_DIR,
      stdio: 'pipe',
      timeout: 45000,
      ...opts,
    }).toString()
  } catch (e) {
    const err = (e.stderr || e.stdout || e.message || '').toString().trim()
    throw new Error(err || e.message)
  }
}

function runSync() {
  const token = process.env.GITHUB_TOKEN
  const repo = process.env.GITHUB_REPO
  if (!token || !repo) return // not configured — skip silently
  if (_running) return
  _running = true

  try {
    // Ensure git identity so commit works on Render
    git('config user.name "cold-bot"')
    git('config user.email "cold-bot@users.noreply.github.com"')

    // Stage only existing state files
    const existing = STATE_FILES.filter(f => fs.existsSync(path.join(REPO_DIR, f)))
    if (!existing.length) { _running = false; return }
    git('add ' + existing.map(f => '"' + f + '"').join(' '))

    // Check if anything staged
    let diff = ''
    try { diff = git('diff --cached --name-only') } catch { diff = '' }
    if (!diff.trim()) { _running = false; return }

    const ts = new Date().toISOString().replace(/[:.]/g, '-')
    git('commit -m "state sync ' + ts + '"')

    // Set auth URL only for this push
    const authUrl = 'https://x-access-token:' + token + '@github.com/' + repo + '.git'
    git('remote set-url origin "' + authUrl + '"')

    // Try to rebase on latest main in case someone else pushed
    try { git('pull --rebase --autostash origin main') } catch (e) { log('rebase warn: ' + e.message.slice(0, 120)) }

    git('push origin HEAD:main')
    log('pushed ' + existing.length + ' files (' + ts + ')')
  } catch (e) {
    log('FAIL: ' + (e.message || e).toString().slice(0, 200))
  } finally {
    _running = false
  }
}

function start() {
  if (_timer) return
  if (!process.env.GITHUB_TOKEN || !process.env.GITHUB_REPO) {
    console.log('[sync] disabled (GITHUB_TOKEN or GITHUB_REPO missing)')
    return
  }
  console.log('[sync] enabled — every ' + (INTERVAL_MS / 60000) + ' min → ' + process.env.GITHUB_REPO)
  setTimeout(runSync, INITIAL_DELAY)
  _timer = setInterval(runSync, INTERVAL_MS)
}

function stop() {
  if (_timer) { clearInterval(_timer); _timer = null }
}

module.exports = { start, stop, runSync }
