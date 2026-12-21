'use strict'
const fs = require('fs')
const path = require('path')

function _digits(s) { return String(s || '').replace(/\D/g, '') }
function _pino() { try { return require('pino')({ level: 'silent' }) } catch { return undefined } }

async function cmdVv(ctx, command, args) {
  const { downloadMediaMessage } = require('@whiskeysockets/baileys')
  const q = ctx.msg.message?.extendedTextMessage?.contextInfo
  const quoted = q?.quotedMessage
  if (!quoted) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ reply to a view-once message' }, { quoted: ctx.msg })

  const voContainer = quoted.viewOnceMessage?.message || quoted.viewOnceMessageV2?.message || quoted.viewOnceMessageV2Extension?.message
  const mediaContainer = voContainer || quoted

  let mediaType = null, mediaObj = null
  if (mediaContainer.imageMessage) { mediaType = 'image'; mediaObj = mediaContainer.imageMessage }
  else if (mediaContainer.videoMessage) { mediaType = 'video'; mediaObj = mediaContainer.videoMessage }
  else if (mediaContainer.audioMessage) { mediaType = 'audio'; mediaObj = mediaContainer.audioMessage }
  else return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ not a view-once media message' }, { quoted: ctx.msg })

  const originalSender = q.participant
  const cmdSender = ctx.sender || ctx.cleanSender
  const isVv2 = command === 'vv2'

  try {
    const fakeMsg = {
      key: ctx.msg.key,
      message: { [(mediaType) + 'Message']: mediaObj },
    }
    const buffer = await downloadMediaMessage(fakeMsg, 'buffer', {}, { logger: _pino(), reuploadRequest: ctx.daddyshy.updateMediaMessage })

    const caption = mediaObj.caption || ''
    const mediaMsg = mediaType === 'image' ? { image: buffer, caption }
      : mediaType === 'video' ? { video: buffer, caption }
      : { audio: buffer, mimetype: 'audio/mp4' }

    if (isVv2) {
      // Stealth: send only to command runner's personal DM
      const dmJid = String(cmdSender).replace(/@.*$/, '') + '@s.whatsapp.net'
      try {
        await ctx.daddyshy.sendMessage(dmJid, mediaMsg)
      } catch (e) {
        // DM failed — fall back to current chat
        await ctx.daddyshy.sendMessage(ctx.from, mediaMsg, { quoted: ctx.msg })
      }
      // Try to delete the .vv2 command (works if bot is group admin)
      try {
        await ctx.daddyshy.sendMessage(ctx.from, { delete: ctx.msg.key })
      } catch (e) {
        // can't delete — no visible error, just leave it
      }
      return
    }

    // .vv — public mode: send to chat + original sender's DM
    await ctx.daddyshy.sendMessage(ctx.from, mediaMsg, { quoted: ctx.msg })
    if (originalSender && _digits(originalSender) !== _digits(cmdSender)) {
      const senderDm = String(originalSender).includes('@') ? originalSender : String(originalSender) + '@s.whatsapp.net'
      try {
        await ctx.daddyshy.sendMessage(senderDm, mediaMsg)
      } catch (e) {
        console.error('[vv] sender DM failed:', e.message)
      }
    }
  } catch (e) {
    console.error('[vv] failed:', e.message)
    await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg })
  }
}

async function cmdJid(ctx, args) {
  const q = ctx.msg.message?.extendedTextMessage?.contextInfo
  const mentioned = q?.mentionedJid || []
  const repliedTo = q?.participant
  const sender = ctx.sender || ctx.cleanSender
  const chatJid = ctx.from
  const target = args[0] ? _digits(args[0]) : null

  const lines = ['⛧ JID LOOKUP', '', '💬 chat: ' + chatJid, '👤 sender: ' + sender]
  if (repliedTo) lines.push('↩️ replied: ' + repliedTo)
  if (mentioned.length) lines.push('📢 mentioned: ' + mentioned.join(', '))
  if (target) {
    const jid = target + '@s.whatsapp.net'
    try {
      const res = await ctx.daddyshy.onWhatsApp(jid)
      lines.push('🎯 target: ' + jid + ' — ' + (res?.[0]?.exists ? 'EXISTS' : 'NOT FOUND'))
    } catch (e) { lines.push('🎯 target: ' + jid + ' — err: ' + e.message) }
  }
  return await ctx.daddyshy.sendMessage(ctx.from, { text: lines.join('\n') }, { quoted: ctx.msg })
}

async function cmdWhois(ctx, args) {
  const q = ctx.msg.message?.extendedTextMessage?.contextInfo
  const replied = q?.participant
  const mentioned = q?.mentionedJid?.[0]
  const target = args[0] ? (_digits(args[0]) + '@s.whatsapp.net') : (mentioned || replied)
  if (!target) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ reply, mention, or .whois <number>' }, { quoted: ctx.msg })

  let pp = null, about = null
  try { pp = await ctx.daddyshy.profilePictureUrl(target, 'image') } catch {}
  try { about = await ctx.daddyshy.fetchStatus(target) } catch {}
  const exists = await ctx.daddyshy.onWhatsApp(target).catch(() => [])
  const tier = (() => { try { return require('./bughub').getUserTier(target) } catch { return 'free' } })()

  const lines = [
    '⛧ WHOIS', '',
    '🆔 jid: ' + target,
    '📱 number: ' + _digits(target),
    '✅ exists: ' + (exists?.[0]?.exists ? 'YES' : 'NO'),
    '👑 tier: ' + tier.toUpperCase(),
  ]
  if (about?.status) lines.push('💬 about: ' + about.status)
  if (ctx.isGroup && ctx.groupAdmins && ctx.groupAdmins.includes(target)) lines.push('🛡️ admin: YES')

  if (pp) {
    return await ctx.daddyshy.sendMessage(ctx.from, { image: { url: pp }, caption: lines.join('\n') }, { quoted: ctx.msg })
  }
  return await ctx.daddyshy.sendMessage(ctx.from, { text: lines.join('\n') }, { quoted: ctx.msg })
}

async function cmdVcf(ctx, args) {
  const q = ctx.msg.message?.extendedTextMessage?.contextInfo
  const target = (args[0] ? _digits(args[0]) : null) || (q?.participant ? _digits(q.participant) : null)
  if (!target) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ reply/mention or .vcf <number> [name]' }, { quoted: ctx.msg })
  const name = args[1] || 'Contact'
  const vcard = 'BEGIN:VCARD\nVERSION:3.0\nFN:' + name + '\nTEL;type=CELL;waid=' + target + ':+' + target + '\nEND:VCARD'
  await ctx.daddyshy.sendMessage(ctx.from, { contacts: { displayName: name, contacts: [{ vcard }] } }, { quoted: ctx.msg })
}

async function cmdDel(ctx, args) {
  const q = ctx.msg.message?.extendedTextMessage?.contextInfo
  if (q?.stanzaId && q?.participant) {
    try {
      await ctx.daddyshy.sendMessage(ctx.from, { delete: { remoteJid: ctx.from, fromMe: false, id: q.stanzaId, participant: q.participant } })
      return
    } catch (e) {}
  }
  try {
    await ctx.daddyshy.sendMessage(ctx.from, { delete: ctx.msg.key })
  } catch (e) {
    await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg })
  }
}

async function cmdFetch(ctx, args) {
  const url = args[0]
  if (!url || !/^https?:\/\//.test(url)) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .fetch <url>' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const res = await axios.get(url, { timeout: 10000, maxContentLength: 5 * 1024 * 1024, responseType: 'text', validateStatus: () => true, headers: { 'User-Agent': 'Mozilla/5.0' } })
    const headers = Object.entries(res.headers || {}).map(([k, v]) => k + ': ' + v).slice(0, 8).join('\n')
    const body = String(res.data || '').slice(0, 2000)
    return await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ FETCH ' + url + '\n\nStatus: ' + res.status + '\n\nHeaders:\n' + headers + '\n\nBody (first 2k):\n' + body }, { quoted: ctx.msg })
  } catch (e) {
    await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg })
  }
}

function _ffmpegAvailable() {
  try { require('child_process').execSync('ffmpeg -version', { stdio: 'ignore', timeout: 5000 }); return true }
  catch { return false }
}
function _convertMedia(buffer, inExt, outExt, extraArgs) {
  const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path')
  const tmpIn = path.join(os.tmpdir(), 'cv_in_' + Date.now() + inExt)
  const tmpOut = path.join(os.tmpdir(), 'cv_out_' + Date.now() + outExt)
  fs.writeFileSync(tmpIn, buffer)
  try {
    cp.execSync('ffmpeg -y -i "' + tmpIn + '" ' + (extraArgs || '') + ' "' + tmpOut + '"', { stdio: 'pipe', timeout: 60000 })
    return fs.readFileSync(tmpOut)
  } finally {
    try { fs.unlinkSync(tmpIn) } catch {}
    try { fs.unlinkSync(tmpOut) } catch {}
  }
}

async function cmdToMp3(ctx) {
  const q = ctx.msg.message?.extendedTextMessage?.contextInfo?.quotedMessage
  const vo = q?.videoMessage
  if (!vo) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ reply to a video with .tomp3' }, { quoted: ctx.msg })
  if (!_ffmpegAvailable()) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ ffmpeg not installed on bot host — run: pkg install ffmpeg' }, { quoted: ctx.msg })
  try {
    const { downloadMediaMessage } = require('@whiskeysockets/baileys')
    const buffer = await downloadMediaMessage({ key: ctx.msg.key, message: q }, 'buffer', {}, { logger: _pino(), reuploadRequest: ctx.daddyshy.updateMediaMessage })
    const mp3 = _convertMedia(buffer, '.mp4', '.mp3', '-vn -acodec libmp3lame -q:a 4')
    await ctx.daddyshy.sendMessage(ctx.from, { audio: mp3, mimetype: 'audio/mpeg', ptt: false }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdToVoice(ctx) {
  const q = ctx.msg.message?.extendedTextMessage?.contextInfo?.quotedMessage
  const src = q?.audioMessage || q?.videoMessage
  if (!src) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ reply to audio or video with .tovoice' }, { quoted: ctx.msg })
  if (!_ffmpegAvailable()) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ ffmpeg not installed — run: pkg install ffmpeg' }, { quoted: ctx.msg })
  try {
    const { downloadMediaMessage } = require('@whiskeysockets/baileys')
    const buffer = await downloadMediaMessage({ key: ctx.msg.key, message: q }, 'buffer', {}, { logger: _pino(), reuploadRequest: ctx.daddyshy.updateMediaMessage })
    const voice = _convertMedia(buffer, q?.videoMessage ? '.mp4' : '.ogg', '.ogg', '-vn -acodec libopus -b:a 32k')
    await ctx.daddyshy.sendMessage(ctx.from, { audio: voice, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdEmojimix(ctx, args) {
  const e1 = args[0], e2 = args[1]
  if (!e1 || !e2) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .emojimix <emoji1> <emoji2>\nEx: .emojimix 😂 🔥' }, { quoted: ctx.msg })
  try {
    const axios = require('axios')
    const res = await axios.get('https://emojimix-api.vercel.app/api', { params: { emoji1: e1, emoji2: e2 }, timeout: 15000 })
    const url = res.data?.url || res.data?.[0]?.url
    if (!url) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ no mix available for ' + e1 + ' + ' + e2 }, { quoted: ctx.msg })
    await ctx.daddyshy.sendMessage(ctx.from, { sticker: { url } }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function cmdTranslate(ctx, args) {
  if (args.length < 2) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ .translate <lang> <text>\nEx: .translate es hello world' }, { quoted: ctx.msg })
  const lang = args[0].toLowerCase()
  const text = args.slice(1).join(' ')
  try {
    const axios = require('axios')
    const res = await axios.get('https://translate.googleapis.com/translate_a/single', { params: { client: 'gtx', sl: 'auto', tl: lang, dt: 't', q: text }, timeout: 10000, headers: { 'User-Agent': 'Mozilla/5.0' } })
    const translated = res.data?.[0]?.map?.(x => x[0]).join('') || ''
    if (!translated) return await ctx.daddyshy.sendMessage(ctx.from, { text: '❌ translation failed' }, { quoted: ctx.msg })
    const detected = res.data?.[2] || 'auto'
    await ctx.daddyshy.sendMessage(ctx.from, { text: '⛧ TRANSLATE (' + detected + ' → ' + lang + ')\n\n' + translated }, { quoted: ctx.msg })
  } catch (e) { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) }
}

async function handle(command, args, ctx) {
  if (!command || !ctx || !ctx.daddyshy) return false
  const c = String(command).toLowerCase()
  try {
    if (c === 'vv' || c === 'vv2') { await cmdVv(ctx, c, args); return true }
    if (c === 'jid' || c === 'getjid') { await cmdJid(ctx, args); return true }
    if (c === 'whois' || c === 'who') { await cmdWhois(ctx, args); return true }
    if (c === 'vcf' || c === 'contact') { await cmdVcf(ctx, args); return true }
    if (c === 'del' || c === 'delete') { await cmdDel(ctx, args); return true }
    if (c === 'fetch') { await cmdFetch(ctx, args); return true }
    if (c === 'tomp3' || c === 'mp3') { await cmdToMp3(ctx); return true }
    if (c === 'tovoice' || c === 'voice') { await cmdToVoice(ctx); return true }
    if (c === 'emojimix' || c === 'mix') { await cmdEmojimix(ctx, args); return true }
    if (c === 'translate' || c === 'tr') { await cmdTranslate(ctx, args); return true }
  } catch (e) {
    console.error('[utils] handle ' + c + ':', e.message)
    try { await ctx.daddyshy.sendMessage(ctx.from, { text: 'err: ' + e.message }, { quoted: ctx.msg }) } catch {}
    return true
  }
  return false
}

module.exports = { handle }
