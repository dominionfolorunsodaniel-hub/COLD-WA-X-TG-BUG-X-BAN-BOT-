'use strict'
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os')
function _ffmpeg() { try { cp.execSync('ffmpeg -version', { stdio: 'ignore', timeout: 4000 }); return true } catch { return false } }
function _ytdlp() { try { cp.execSync('yt-dlp --version', { stdio: 'ignore', timeout: 4000 }); return true } catch { return false } }

async function cmdPlay(ctx, args) {
  const q = args.join(' ')
  if (!q) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .play <song>' }, { quoted: ctx.msg })
  if (!_ytdlp()) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ yt-dlp not installed — run: pkg install yt-dlp ffmpeg' }, { quoted: ctx.msg })
  await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ searching youtube…' }, { quoted: ctx.msg })
  try {
    const tmp = path.join(os.tmpdir(), 'yt_' + Date.now() + '.mp3')
    cp.execSync('yt-dlp -x --audio-format mp3 --audio-quality 5 -o "' + tmp + '" "ytsearch1:' + q.replace(/"/g, '') + '"', { stdio: 'pipe', timeout: 120000 })
    if (!fs.existsSync(tmp)) throw new Error('download failed')
    const buf = fs.readFileSync(tmp)
    const title = (cp.execSync('yt-dlp --get-title --print "%(title)s" "ytsearch1:' + q.replace(/"/g, '') + '"', { stdio: 'pipe', timeout: 20000 }).toString().trim()) || q
    await ctx.daddyshy.sendMessage(ctx.from, { audio: buf, mimetype: 'audio/mpeg', ptt: false, fileName: title + '.mp3' }, { quoted: ctx.msg })
    try { fs.unlinkSync(tmp) } catch {}
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message.slice(0, 300) }, { quoted: ctx.msg }) }
}

async function cmdTikTok(ctx, args) {
  const url = args[0]
  if (!url || !url.includes('tiktok')) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .tiktok <url>' }, { quoted: ctx.msg })
  if (!_ytdlp()) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ yt-dlp not installed' }, { quoted: ctx.msg })
  await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ downloading…' }, { quoted: ctx.msg })
  try {
    const tmp = path.join(os.tmpdir(), 'tt_' + Date.now() + '.mp4')
    cp.execSync('yt-dlp -o "' + tmp + '" -f "best[ext=mp4]/best" "' + url + '"', { stdio: 'pipe', timeout: 120000 })
    if (!fs.existsSync(tmp)) throw new Error('download failed')
    const buf = fs.readFileSync(tmp)
    await ctx.daddyshy.sendMessage(ctx.from, { video: buf, mimetype: 'video/mp4', caption: '⛧ tiktok' }, { quoted: ctx.msg })
    try { fs.unlinkSync(tmp) } catch {}
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message.slice(0, 300) }, { quoted: ctx.msg }) }
}

async function cmdSS(ctx, args) {
  const url = args[0]
  if (!url || !/^https?:\/\//.test(url)) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .ss <url>' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const shotUrl = 'https://image.thum.io/get/width/1200/crop/900/' + encodeURIComponent(url)
    const res = await axios.get(shotUrl, { responseType: 'arraybuffer', timeout: 25000, headers: { 'User-Agent': 'Mozilla/5.0' } })
    await ctx.daddyshy.sendMessage(ctx.from, { image: Buffer.from(res.data), caption: '⛧ screenshot: ' + url }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdBrat(ctx, args) {
  const text = args.join(' ')
  if (!text) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .brat <text>' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const res = await axios.get('https://brat.caliphdev.com/api/brat', { params: { text }, responseType: 'arraybuffer', timeout: 20000 })
    await ctx.daddyshy.sendMessage(ctx.from, { sticker: Buffer.from(res.data) }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function handle(command, args, ctx) {
  if (!command || !ctx || !ctx.daddyshy) return false
  const c = String(command).toLowerCase()
  try {
    if (c === 'play' || c === 'song' || c === 'audio') { await cmdPlay(ctx, args); return true }
    if (c === 'tiktok' || c === 'tt') { await cmdTikTok(ctx, args); return true }
    if (c === 'ss' || c === 'screenshot') { await cmdSS(ctx, args); return true }
    if (c === 'brat') { await cmdBrat(ctx, args); return true }
  } catch (e) {
    console.error('[downloads] ' + c + ':', e.message)
    try { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) } catch {}
    return true
  }
  return false
}
module.exports = { handle }
