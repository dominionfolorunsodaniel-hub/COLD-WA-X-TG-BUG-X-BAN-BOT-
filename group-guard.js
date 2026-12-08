'use strict';
// group-guard.js — antilink / antispam / antifwd / antibadword enforcement
const fs = require('fs-extra');
const path = require('path');

const SETTINGS_PATH = path.join(process.cwd(), 'group_settings.json');
const _metaCache = new Map();
const _spamWindow = new Map();

function loadSettings() {
  try { return fs.readJsonSync(SETTINGS_PATH) || {}; } catch { return {}; }
}
function saveSettings(s) {
  try { fs.writeJsonSync(SETTINGS_PATH, s, { spaces: 2 }); } catch {}
}
function getSetting(groupJid, key) {
  const s = loadSettings();
  return !!(s[groupJid] && s[groupJid][key]);
}
function setSetting(groupJid, key, val) {
  const s = loadSettings();
  if (!s[groupJid]) s[groupJid] = {};
  s[groupJid][key] = !!val;
  saveSettings(s);
  return true;
}

async function getGroupMeta(sock, jid) {
  const c = _metaCache.get(jid);
  if (c && Date.now() - c.ts < 5 * 60 * 1000) return c.meta;
  try {
    const meta = await sock.groupMetadata(jid);
    _metaCache.set(jid, { meta, ts: Date.now() });
    return meta;
  } catch { return null; }
}

const LINK_RE = /(https?:\/\/|www\.|wa\.me\/|chat\.whatsapp\.com\/|t\.me\/|telegram\.me\/)/i;
const BADWORDS = ['fuck','shit','bitch','asshole','bastard','dick','pussy'];

function extractText(m) {
  const x = m.message || {};
  return String(
    x.conversation
    || x.extendedTextMessage?.text
    || x.imageMessage?.caption
    || x.videoMessage?.caption
    || x.documentMessage?.caption
    || ''
  ).toLowerCase();
}
function isForwarded(m) {
  const x = m.message || {};
  const ci = x.extendedTextMessage?.contextInfo
          || x.imageMessage?.contextInfo
          || x.videoMessage?.contextInfo
          || x.documentMessage?.contextInfo;
  return !!(ci && ci.isForwarded);
}

async function enforce(sock, m, opts) {
  const from = m.key.remoteJid;
  if (!from || !from.endsWith('@g.us')) return;
  if (m.key.fromMe) return;
  const sender = m.key.participant || m.key.remoteJid;
  if (!sender) return;
  if (sender === sock.user?.id) return;

  const meta = opts.groupMeta || await getGroupMeta(sock, from);
  if (!meta) return;
  const adminJids = new Set(
    (meta.participants || [])
      .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
      .map(p => p.id)
  );
  if (adminJids.has(sender)) return;

  const text = extractText(m);

  if (getSetting(from, 'antilink') && LINK_RE.test(text)) {
    await sock.sendMessage(from, { delete: m.key }).catch(() => {});
    await sock.sendMessage(from, {
      text: `@${sender.split('@')[0]} links not allowed.`,
      mentions: [sender]
    }).catch(() => {});
    return;
  }

  if (getSetting(from, 'antispam')) {
    const key = from + '|' + sender;
    const now = Date.now();
    _spamWindow.set(key, (_spamWindow.get(key) || []).filter(t => now - t < 10000));
    const arr = _spamWindow.get(key);
    arr.push(now);
    if (arr.length >= 6) {
      await sock.sendMessage(from, {
        text: `@${sender.split('@')[0]} slow down.`,
        mentions: [sender]
      }).catch(() => {});
      _spamWindow.delete(key);
      return;
    }
  }

  if (getSetting(from, 'antifwd') && isForwarded(m)) {
    await sock.sendMessage(from, { delete: m.key }).catch(() => {});
    await sock.sendMessage(from, {
      text: `@${sender.split('@')[0]} forwarded msgs not allowed.`,
      mentions: [sender]
    }).catch(() => {});
    return;
  }

  if (getSetting(from, 'antibadword')) {
    const hit = BADWORDS.find(w => text.includes(w));
    if (hit) {
      await sock.sendMessage(from, { delete: m.key }).catch(() => {});
      await sock.sendMessage(from, {
        text: `@${sender.split('@')[0]} keep it clean.`,
        mentions: [sender]
      }).catch(() => {});
    }
  }
}

function stats() {
  const s = loadSettings();
  return {
    groupsConfigured: Object.keys(s).length,
    toggles: Object.fromEntries(
      Object.entries(s).map(([jid, cfg]) => [jid, Object.keys(cfg).filter(k => cfg[k])])
    )
  };
}

module.exports = { enforce, getSetting, setSetting, stats, getGroupMeta, BADWORDS };
