'use strict'
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process')

async function cmdAI(ctx, args) {
  const prompt = args.join(' ')
  if (!prompt) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .ai <prompt>' }, { quoted: ctx.msg })
  await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ thinking…' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const res = await axios.get('https://text.pollinations.ai/' + encodeURIComponent(prompt), { timeout: 45000 })
    const text = String(res.data || '').trim()
    await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ AI\n\n' + text.slice(0, 4000) }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdImagine(ctx, args) {
  const prompt = args.join(' ')
  if (!prompt) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .imagine <prompt>' }, { quoted: ctx.msg })
  await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ generating…' }, { quoted: ctx.msg })
  try {
    const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?width=1024&height=1024&nologo=true&seed=' + Math.floor(Math.random() * 1e6)
    await ctx.daddyshy.sendMessage(ctx.from, { image: { url }, caption: '⛧ ' + prompt }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdTTS(ctx, args) {
  if (args.length < 2) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .tts <lang> <text>\nEx: .tts en hello world' }, { quoted: ctx.msg })
  const lang = args[0].toLowerCase()
  const text = args.slice(1).join(' ')
  try {
    const axios = require('axios')
    const res = await axios.get('https://translate.google.com/translate_tts', { params: { ie: 'UTF-8', tl: lang, client: 'tw-ob', q: text.slice(0, 200) }, responseType: 'arraybuffer', timeout: 20000, headers: { 'User-Agent': 'Mozilla/5.0' } })
    await ctx.daddyshy.sendMessage(ctx.from, { audio: Buffer.from(res.data), mimetype: 'audio/mpeg', ptt: true }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function handle(command, args, ctx) {
  if (!command || !ctx || !ctx.daddyshy) return false
  const c = String(command).toLowerCase()
  try {
    if (c === 'ai' || c === 'gpt' || c === 'ask') { await cmdAI(ctx, args); return true }
    if (c === 'imagine' || c === 'img' || c === 'gen') { await cmdImagine(ctx, args); return true }
    if (c === 'tts' || c === 'speak') { await cmdTTS(ctx, args); return true }
  } catch (e) {
    console.error('[ai] ' + c + ':', e.message)
    try { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) } catch {}
    return true
  }
  return false
}
module.exports = { handle }
