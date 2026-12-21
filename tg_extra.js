'use strict'
const fs = require('fs')
const path = require('path')

module.exports = function registerTgExtra(bot, opts) {
  const { activeSockets, newUser, config } = opts || {}
  const OWNER_ID = String(process.env.OWNER_ID || config?.OWNER_ID || '8638513243')
  const isOwner = (id) => String(id) === OWNER_ID
  const sleep = (ms) => new Promise(r => setTimeout(r, ms))

  function readJson(f, def) {
    try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')) } catch { return def }
  }
  function premiumCount() {
    const p = readJson('premium.json', {})
    const now = Date.now()
    return Object.values(p).filter(r => !r.expiresAt || Number(r.expiresAt) > now).length
  }

  // /help
  bot.onText(/^\/help(?:@\w+)?$/, async (msg) => {
    const text =
      '⛧ COLD BOT — TELEGRAM COMMANDS ⛧\n\n' +
      '👤 ACCOUNT\n' +
      '/start — open menu\n' +
      '/menu — main menu\n' +
      '/pair — pair a WhatsApp number\n' +
      '/mypremium — your premium status\n' +
      '/myid — show your Telegram ID\n\n' +
      '💎 PREMIUM\n' +
      '/premium — plans & prices\n' +
      '/buy — payment details\n' +
      '/gift — owner only: gift premium\n' +
      '/refer <code> — bind a referral\n' +
      '/myrefer — your referral stats\n' +
      '/leaderboard — top inviters\n\n' +
      '🛟 SUPPORT\n' +
      'Contact @COLDFX26\n' +
      'Support bot: @Coldbooking_bot\n\n' +
      'Type /start to begin.'
    await bot.sendMessage(msg.chat.id, text).catch(() => {})
  })

  // /myid
  bot.onText(/^\/myid(?:@\w+)?$/, async (msg) => {
    const u = msg.from || {}
    const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || 'Unknown'
    const text = '🆔 YOUR ID\n\n' +
      'Name: ' + name + '\n' +
      'ID: ' + u.id + '\n' +
      'Username: ' + (u.username ? '@' + u.username : 'none') + '\n' +
      'Language: ' + (u.language_code || 'unknown')
    await bot.sendMessage(msg.chat.id, text).catch(() => {})
  })

  // /status
  bot.onText(/^\/status(?:@\w+)?$/, async (msg) => {
    const up = process.uptime()
    const d = Math.floor(up / 86400), h = Math.floor((up % 86400) / 3600), m = Math.floor((up % 3600) / 60)
    const mem = (process.memoryUsage().rss / 1024 / 1024).toFixed(1)
    const sessions = activeSockets && activeSockets.size !== undefined ? activeSockets.size : '?'
    const users = newUser ? newUser.count() : 0
    const text = '⛧ BOT STATUS\n\n' +
      '⏱ Uptime: ' + d + 'd ' + h + 'h ' + m + 'm\n' +
      '💾 RAM: ' + mem + ' MB\n' +
      '📱 Active WA sessions: ' + sessions + '\n' +
      '👥 Tracked TG users: ' + users + '\n' +
      '💎 Active premium: ' + premiumCount() + '\n' +
      '🟢 Status: online'
    await bot.sendMessage(msg.chat.id, text).catch(() => {})
  })

  // /buy
  bot.onText(/^\/buy(?:@\w+)?$/, async (msg) => {
    const text =
      '⛧ PAYMENT (MANUAL) ⛧\n\n' +
      '🏦 Bank: Moniepoint\n' +
      '💳 Account: 8100481004\n' +
      '👤 Name: Daniel Dominion Folorunso\n\n' +
      'PLANS:\n' +
      '• PRO — ₦3,000 / month\n' +
      '• ELITE — ₦8,000 / month\n' +
      '• RESELLER — ₦15,000 / month\n' +
      '• GOD — ₦20,000 lifetime\n\n' +
      'HOW TO UPGRADE:\n' +
      '1. Send the amount to the account above\n' +
      '2. Message @COLDFX26 on Telegram with:\n' +
      '   • your WhatsApp number\n' +
      '   • the tier you want\n' +
      '   • payment screenshot\n' +
      '3. Upgraded within 10–30 minutes\n\n' +
      '⚠️ Automatic payment: coming soon'
    await bot.sendMessage(msg.chat.id, text).catch(() => {})
  })

  // /broadcast <msg> — owner only
  bot.onText(/^\/broadcast(?:@\w+)?\s+([\s\S]+)$/, async (msg, match) => {
    if (!isOwner(msg.from.id)) return bot.sendMessage(msg.chat.id, '❌ Owner only.').catch(() => {})
    const text = (match[1] || '').trim()
    if (!text) return bot.sendMessage(msg.chat.id, '❌ /broadcast <message>').catch(() => {})
    const users = newUser ? newUser.listAll() : []
    if (!users.length) return bot.sendMessage(msg.chat.id, 'No users tracked.').catch(() => {})
    await bot.sendMessage(msg.chat.id, '⛧ Broadcasting to ' + users.length + ' users...').catch(() => {})
    let ok = 0, fail = 0
    for (const u of users) {
      try {
        await bot.sendMessage(String(u.id), '⛧ ANNOUNCEMENT\n\n' + text)
        ok++
      } catch { fail++ }
      await sleep(600)
    }
    await bot.sendMessage(msg.chat.id, '✅ Broadcast done\nok: ' + ok + ' · fail: ' + fail).catch(() => {})
  })

  // /backup — owner only
  bot.onText(/^\/backup(?:@\w+)?$/, async (msg) => {
    if (!isOwner(msg.from.id)) return bot.sendMessage(msg.chat.id, '❌ Owner only.').catch(() => {})
    const files = ['premium.json', 'owner.json', 'sudo.json', 'seen-users.json', 'changelog.json']
    const found = files.filter(f => fs.existsSync(path.join(__dirname, f)))
    if (!found.length) return bot.sendMessage(msg.chat.id, 'No backup files found.').catch(() => {})
    for (const f of found) {
      try {
        await bot.sendDocument(msg.chat.id, path.join(__dirname, f), { caption: '⛧ backup: ' + f })
      } catch (e) {
        await bot.sendMessage(msg.chat.id, '❌ ' + f + ': ' + e.message).catch(() => {})
      }
      await sleep(300)
    }
  })

  console.log('[tg_extra] commands registered: /help /myid /status /buy /broadcast /backup')
}
