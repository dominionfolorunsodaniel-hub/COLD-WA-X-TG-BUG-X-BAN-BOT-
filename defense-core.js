'use strict';
// defense-core.js — inbound payload detection + antibug enforcement
const fs = require('fs-extra');
const path = require('path');

const ANTIBUG_PATH = path.join(process.cwd(), 'antibug.json');
const HITS_PATH    = path.join(process.cwd(), 'defense-hits.json');

let _stats = { scanned: 0, dropped: 0, hits: [] };
try { _stats = Object.assign(_stats, fs.readJsonSync(HITS_PATH)); } catch {}

function _save() {
  try {
    _stats.hits = (_stats.hits || []).slice(-200);
    fs.writeJsonSync(HITS_PATH, _stats, { spaces: 2 });
  } catch {}
}

// ---- antibug config ----
function loadAntiBug() {
  try {
    const d = fs.readJsonSync(ANTIBUG_PATH);
    if (!Array.isArray(d.numbers)) d.numbers = [];
    if (typeof d.enabled !== 'boolean') d.enabled = true;
    return d;
  } catch { return { enabled: true, numbers: [], note: '' }; }
}
function saveAntiBug(d) {
  try { fs.writeJsonSync(ANTIBUG_PATH, d, { spaces: 2 }); return true; } catch { return false; }
}
const _digits = n => String(n || '').replace(/\D/g, '');
function isProtected(num) {
  const d = _digits(num); if (!d) return false;
  const cfg = loadAntiBug();
  if (!cfg.enabled) return false;
  return cfg.numbers.some(x => _digits(x) === d);
}
function addProtection(num) {
  const d = _digits(num); if (!d) return false;
  const cfg = loadAntiBug();
  if (!cfg.numbers.some(x => _digits(x) === d)) cfg.numbers.push(d);
  return saveAntiBug(cfg);
}
function removeProtection(num) {
  const d = _digits(num); if (!d) return false;
  const cfg = loadAntiBug();
  const before = cfg.numbers.length;
  cfg.numbers = cfg.numbers.filter(x => _digits(x) !== d);
  return saveAntiBug(cfg) ? before !== cfg.numbers.length : false;
}
function listProtection() { return loadAntiBug().numbers; }

// ---- payload signature detection ----
// Each detector returns a short tag if a known crash pattern is present
const MAX_TEXT        = 40000;   // oversize text
const MAX_CAPTION     = 5000;
const MAX_POLL_OPT    = 100;
const MAX_VCARD       = 500;
const MAX_INTERACTIVE = 30;
const MAX_NESTED      = 8;
const MAX_THUMB_BYTES = 32768;

function _walk(obj, depth) {
  // bounded recursive walk — refuse to descend beyond depth
  return depth > MAX_NESTED ? null : obj;
}

function detect(msg) {
  if (!msg || !msg.message) return null;
  const m = msg.message;

  // unwrap viewOnce / ephemeral / edited wrappers
  const inner = _walk(m.viewOnceMessage?.message
    || m.viewOnceMessageV2?.message
    || m.viewOnceMessageV2Extension?.message
    || m.ephemeralMessage?.message
    || m, 0);
  if (!inner || typeof inner !== 'object') return null;

  // oversize text
  const conv = inner.conversation || inner.extendedTextMessage?.text;
  if (typeof conv === 'string' && conv.length > MAX_TEXT) return 'oversize_text';
  if (typeof conv === 'string' && conv.length > 2000 && /[\u200B-\u200D\uFEFF]/.test(conv)) {
    // zero-width flood
    const zw = (conv.match(/[\u200B-\u200D\uFEFF]/g) || []).length;
    if (zw > 500) return 'zerowidth_flood';
  }

  // oversized caption on media
  const caps = [
    inner.imageMessage?.caption, inner.videoMessage?.caption,
    inner.documentMessage?.caption, inner.audioMessage?.caption
  ];
  for (const c of caps) {
    if (typeof c === 'string' && c.length > MAX_CAPTION) return 'oversize_caption';
    if (typeof c === 'string' && c.length > 200 && /[\u200B-\u200D\uFEFF]/.test(c)) {
      const zw = (c.match(/[\u200B-\u200D\uFEFF]/g) || []).length;
      if (zw > 100) return 'zerowidth_caption';
    }
  }

  // corrupt image — no fileLength, directPath present, empty sha
  const img = inner.imageMessage;
  if (img) {
    const sha = img.fileSha256;
    const isCorrupt = img.fileLength === 0
      && typeof img.directPath === 'string'
      && img.directPath.startsWith('/v/')
      && (!sha || (Buffer.isBuffer(sha) && sha.every(b => b === 0)));
    if (isCorrupt) return 'corrupt_image';
    const thumb = img.jpegThumbnail;
    if (thumb && Buffer.isBuffer(thumb) && thumb.length > MAX_THUMB_BYTES) return 'oversize_thumb';
  }

  // poll with too many options
  const poll = inner.pollCreationMessage || inner.pollCreationMessageV3;
  if (poll && Array.isArray(poll.options) && poll.options.length > MAX_POLL_OPT) return 'poison_poll';
  if (poll && poll.name && typeof poll.name === 'string' && poll.name.length > 500) return 'poison_poll_name';

  // vcard parcel
  const contacts = inner.contactsMessage;
  if (contacts) {
    const arr = contacts.contacts || contacts.contactList || [];
    if (Array.isArray(arr) && arr.length > MAX_VCARD) return 'mega_vcard';
    // RTL override in display name (render-crash pattern)
    const dn = contacts.displayName;
    if (typeof dn === 'string' && /[\u202A-\u202E\u2066-\u2069]/.test(dn)) return 'rtl_vcard';
  }

  // interactive with too many rows
  const iflow = inner.interactiveMessage;
  if (iflow) {
    try {
      const params = JSON.parse(iflow.nativeFlowMessage?.messageParamsJson || '{}');
      const buttons = params?.paramsJson?.buttons || [];
      const rowCount = buttons.reduce((acc, b) => {
        try {
          const bp = JSON.parse(b.buttonParamsJson || '{}');
          const rows = (bp.sections || []).reduce((a, s) => a + (s.rows?.length || 0), 0);
          return acc + rows;
        } catch { return acc; }
      }, 0);
      if (rowCount > MAX_INTERACTIVE * 5) return 'fat_interactive';
    } catch {}
    const bodyText = iflow.body?.text;
    if (typeof bodyText === 'string' && bodyText.length > 8000) return 'oversize_interactive_body';
  }

  // deeply nested quote
  let q = inner.extendedTextMessage?.contextInfo?.quotedMessage
       || inner.imageMessage?.contextInfo?.quotedMessage;
  let depth = 0;
  while (q && depth < MAX_NESTED + 1) {
    q = q.extendedTextMessage?.contextInfo?.quotedMessage;
    depth++;
  }
  if (depth > MAX_NESTED) return 'nested_quote_bomb';

  return null;
}

// ---- inbound enforcement ----
let _selfJid = null;
function setSelf(jid) { _selfJid = jid; }

async function inspect(sock, m) {
  _stats.scanned = (_stats.scanned || 0) + 1;
  const tag = detect(m);
  if (!tag) return { dropped: false };

  const from = m.key?.remoteJid || '';
  const sender = m.key?.participant || m.key?.remoteJid || '';

  // Don't inspect our own outbound
  if (m.key?.fromMe) return { dropped: false, tag };

  // Drop if sender is protected OR general antibug enabled
  const cfg = loadAntiBug();
  const senderNum = _digits(sender.split('@')[0]);
  const senderProtected = isProtected(senderNum);

  _stats.hits = _stats.hits || [];
  _stats.hits.push({
    ts: Date.now(), tag, from, sender: senderNum, protected: senderProtected
  });

  if (cfg.enabled || senderProtected) {
    _stats.dropped = (_stats.dropped || 0) + 1;
    _save();
    try {
      // best-effort delete the message from the chat
      await sock.sendMessage(from, { delete: m.key }).catch(() => {});
    } catch {}
    return { dropped: true, tag };
  }

  _save();
  return { dropped: false, tag };
}

function stats() {
  return {
    scanned: _stats.scanned || 0,
    dropped: _stats.dropped || 0,
    recent: (_stats.hits || []).slice(-15),
    antibug: loadAntiBug()
  };
}

module.exports = {
  detect, inspect, setSelf, stats,
  loadAntiBug, saveAntiBug,
  isProtected, addProtection, removeProtection, listProtection
};
