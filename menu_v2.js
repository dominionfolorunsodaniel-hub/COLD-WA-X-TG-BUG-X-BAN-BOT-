'use strict'
const path = require('path')

const TABS = {
  main:    { title: '⛧ MAIN',    rows: [['🐛 BUGS', 'bug:android'], ['👤 ACCOUNT', 'tab:account'], ['⚡ ADVANCED', 'tab:advanced'], ['ℹ️ INFO', 'tab:info']] },
  android: { title: '🤖 ANDROID', rows: [['🔴 bomb', 'cmdhint:android-bomb'], ['🟠 ghost', 'cmdhint:android-ghost'], ['⚪ ghosttext', 'cmdhint:android-ghosttext'], ['⚪ blank-crash', 'cmdhint:blank-crash'], ['↩️ BACK', 'tab:main']] },
  account: { title: '👤 ACCOUNT', rows: [['⬆️ UPGRADE', 'cmdhint:upgrade'], ['📊 PROFILE', 'cmdhint:profile'], ['🔥 STREAK', 'cmdhint:streak'], ['👥 REFERRAL', 'cmdhint:referral'], ['↩️ BACK', 'tab:main']] },
  advanced:{ title: '⚡ ADVANCED', rows: [['⏰ SCHEDULE', 'cmdhint:schedule'], ['🎯 MULTI', 'cmdhint:multi'], ['🔔 WEBHOOK', 'cmdhint:webhook'], ['📜 CHANGELOG', 'cmdhint:changelog'], ['↩️ BACK', 'tab:main']] },
  info:    { title: 'ℹ️ INFO',   rows: [['❓ HELP', 'cmdhint:help'], ['🎛️ MODES', 'cmdhint:modes'], ['🔍 PROBE', 'cmdhint:probe'], ['📡 STATUS', 'cmdhint:ping'], ['↩️ BACK', 'tab:main']] },
}

async function sendMenu(sock, from, msg, tab) {
  const t = TABS[tab || 'main'] || TABS.main
  const text = '⛧═══════════════════════════⛧\n  ' + t.title + '\n⛧═══════════════════════════⛧\n\nTap below ↓'
  const rows = t.rows.map(([label, cmd]) => ({ title: label, rowId: cmd }))
  await sock.sendMessage(from, {
    text,
    footer: 'cold bot · tap to navigate',
    title: 'menu',
    buttonText: 'Open menu',
    sections: [{ title: t.title, rows }],
  }, { quoted: msg })
}

async function handleButton(buttonId, sock, from, msg, ctx) {
  if (!buttonId) return false
  if (buttonId.startsWith('tab:')) {
    const tab = buttonId.slice(4)
    await sendMenu(sock, from, msg, tab)
    return true
  }
  if (buttonId.startsWith('bug:')) {
    const cat = buttonId.slice(4)
    await sendMenu(sock, from, msg, cat)
    return true
  }
  if (buttonId.startsWith('cmdhint:')) {
    const cmd = buttonId.slice(8)
    const fakeMsg = { ...msg, message: { ...msg.message, extendedTextMessage: { text: '.' + cmd } } }
    await sock.sendMessage(from, { text: '⛧ run .' + cmd }, { quoted: msg })
    return true
  }
  return false
}

module.exports = { TABS, sendMenu, handleButton }
