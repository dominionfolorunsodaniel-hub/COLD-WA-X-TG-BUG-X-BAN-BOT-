#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")"

echo "[1/4] writing defense-core.js — antibug + payload detection"
cat > defense-core.js << 'DC_EOF'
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
DC_EOF
echo "  ✓ defense-core.js written"

echo "[2/4] writing resilience.js — reconnect backoff + session recovery"
cat > resilience.js << 'EOF_R'
'use strict';
// resilience.js — exponential reconnect backoff + crash counter
const fs = require('fs-extra');
const path = require('path');

const STATE_PATH = path.join(process.cwd(), 'resilience-state.json');

let _state = {
  attempts: 0,
  lastDisconnect: 0,
  lastReason: '',
  connectStart: 0,
  sessions: 0
};
try { _state = Object.assign(_state, fs.readJsonSync(STATE_PATH)); } catch {}

function _save() {
  try { fs.writeJsonSync(STATE_PATH, _state, { spaces: 2 }); } catch {}
}

function backoffMs() {
  // 1s, 2s, 4s, 8s, 16s, 30s cap, +jitter
  const base = Math.min(30000, Math.pow(2, Math.min(5, _state.attempts)) * 1000);
  return base + Math.floor(Math.random() * 1500);
}

function onConnect() {
  _state.connectStart = Date.now();
  _state.attempts = 0;      // reset on success
  _state.lastReason = '';
  _state.sessions = (_state.sessions || 0) + 1;
  _save();
}

function onDisconnect(reason) {
  _state.attempts = (_state.attempts || 0) + 1;
  _state.lastDisconnect = Date.now();
  _state.lastReason = String(reason || 'unknown').slice(0, 200);
  _save();
  return backoffMs();
}

function status() {
  return {
    attempts: _state.attempts || 0,
    nextBackoffMs: backoffMs(),
    lastReason: _state.lastReason || '',
    lastDisconnect: _state.lastDisconnect
      ? new Date(_state.lastDisconnect).toISOString()
      : 'never',
    uptimeMs: _state.connectStart ? Date.now() - _state.connectStart : 0,
    totalSessions: _state.sessions || 0
  };
}

module.exports = { backoffMs, onConnect, onDisconnect, status };
EOF_R
echo "  ✓ resilience.js written"

echo "[3/4] writing diagnostics.js"
cat > diagnostics.js << 'DEF_D_EOF'
'use strict';
// diagnostics.js — one-shot health snapshot
const fs = require('fs-extra');
const path = require('path');

function _exists(p) { try { fs.accessSync(p); return true; } catch { return false; } }
function _sizeKb(p) { try { return Math.round(fs.statSync(p).size / 1024) + 'KB'; } catch { return '-'; } }

function collect(deps) {
  const { daddyshy, defense, resilience, hardening, bugMenuScale } = deps;
  const out = [];
  const hr = '━'.repeat(24);

  out.push('📊 DIAGNOSTICS');
  out.push(hr);

  // process
  const mem = process.memoryUsage();
  out.push('Process');
  out.push('  pid:     ' + process.pid);
  out.push('  uptime:  ' + Math.round(process.uptime() / 60) + 'min');
  out.push('  rss:     ' + Math.round(mem.rss / 1024 / 1024) + 'MB');
  out.push('  heap:    ' + Math.round(mem.heapUsed / 1024 / 1024) + 'MB / ' + Math.round(mem.heapTotal / 1024 / 1024) + 'MB');
  out.push('');

  // connection
  out.push('Connection');
  if (daddyshy?.user) {
    out.push('  jid:     ' + daddyshy.user.id);
    out.push('  name:    ' + (daddyshy.user.name || '-'));
  } else {
    out.push('  jid:     (not connected)');
  }
  if (resilience) {
    const r = resilience.status();
    out.push('  sessions:' + r.totalSessions);
    out.push('  uptime:  ' + Math.round(r.uptimeMs / 1000) + 's');
    out.push('  attempts:' + r.attempts + ' (next backoff ' + Math.round(r.nextBackoffMs / 1000) + 's)');
    if (r.lastReason) out.push('  last:    ' + r.lastReason);
  }
  out.push('');

  // defense
  if (defense) {
    const d = defense.stats();
    out.push('Defense');
    out.push('  scanned: ' + d.scanned);
    out.push('  dropped: ' + d.dropped);
    out.push('  antibug: ' + (d.antibug.enabled ? 'ON' : 'OFF') + ' / ' + d.antibug.numbers.length + ' protected');
    if (d.recent.length) {
      out.push('  recent hits:');
      d.recent.slice(-5).forEach(h => {
        out.push('    ' + h.tag + ' from ' + h.sender + (h.protected ? ' [PROT]' : ''));
      });
    }
  } else {
    out.push('Defense: module not loaded');
  }
  out.push('');

  // hardening
  if (hardening) {
    const h = hardening.rateStatus();
    out.push('Rate');
    out.push('  sends/min:' + h.sendsPerMin + ' / ' + h.hard + ' (level: ' + h.level + ')');
  }
  out.push('');

  // menu cache
  if (bugMenuScale) {
    try {
      const s = bugMenuScale.stats();
      out.push('Menu Cache');
      out.push('  tabs cached:   ' + (s.cached || []).join(', '));
      out.push('  cooldown users:' + (s.cooldownUsers || 0));
    } catch {}
    out.push('');
  }

  // files
  out.push('Files');
  ['antibug.json','proxies.json','premium.json','premium-users.json',
   'sessions','defense-hits.json','resilience-state.json'].forEach(f => {
    out.push('  ' + f.padEnd(22) + (_exists(f) ? _sizeKb(f) : 'missing'));
  });

  return out.join('\n');
}

module.exports = { collect };
DEF_D_EOF
echo "  ✓ diagnostics.js written"

echo "[4/4] patching daniel.js — wire everything"
cat > patch-defense.js << 'PJS_EOF'
'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-defense-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
const changes = [];

// requires
if (!src.includes("require('./defense-core')")) {
  const eol = src.indexOf('\n');
  const reqs = [
    "const defense = require('./defense-core')",
    "const resilience = require('./resilience')",
    "const diagnostics = require('./diagnostics')",
    ""
  ].join('\n');
  src = src.slice(0, eol + 1) + reqs + src.slice(eol + 1);
  changes.push('3 requires added');
}

// inbound defense hook + resilience on connect
if (!src.includes('__defenseHooked')) {
  const evAnchor = 'daddyshy.ev.on(';
  const evIdx = src.indexOf(evAnchor);
  if (evIdx !== -1) {
    const hook = [
      '/* __defenseHooked */',
      'daddyshy.ev.on("messages.upsert", async (upd) => {',
      '    if (upd.type !== "notify") return;',
      '    if (daddyshy.user?.id && !defense.__selfSet) { defense.setSelf(daddyshy.user.id); defense.__selfSet = true; }',
      '    for (const m of upd.messages) {',
      '        try {',
      '            const r = await defense.inspect(daddyshy, m);',
      '            if (r.dropped) console.log("[DEFENSE] dropped " + r.tag);',
      '        } catch (e) {}',
      '    }',
      '});',
      'daddyshy.ev.on("connection.update", (u) => {',
      '    try {',
      '        if (u.connection === "open") resilience.onConnect();',
      '        if (u.connection === "close") {',
      '            const ms = resilience.onDisconnect(u.lastDisconnect?.error?.message || "closed");',
      '            console.log("[RESILIENCE] closed — backoff " + Math.round(ms/1000) + "s");',
      '        }',
      '    } catch (e) {}',
      '});',
      ''
    ].join('\n');
    src = src.slice(0, evIdx) + hook + src.slice(evIdx);
    changes.push('defense + resilience listeners attached');
  }
}

// new command cases
if (!src.includes('case "diagnostics"')) {
  const insertBefore = '            case "bugs":\n            case "bugmenu": {';
  const newCases = [
    '            case "diagnostics": {',
    '                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });',
    '                const _diag = diagnostics.collect({',
    '                    daddyshy, defense, resilience,',
    '                    hardening: (typeof hardeningMod !== "undefined") ? hardeningMod : null,',
    '                    bugMenuScale: (typeof bugMenuScale !== "undefined") ? bugMenuScale : null',
    '                });',
    '                return await daddyshy.sendMessage(from, { text: "```" + _diag + "```" }, { quoted: msg });',
    '            }',
    '            case "antibug": {',
    '                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });',
    '                const _abSub = (args[0] || "").toLowerCase();',
    '                const _abNum = (args[1] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\\D/g, "");',
    '                if (_abSub === "on") { const c = defense.loadAntiBug(); c.enabled = true; defense.saveAntiBug(c); return await daddyshy.sendMessage(from, { text: "✅ antibug ON" }, { quoted: msg }); }',
    '                if (_abSub === "off") { const c = defense.loadAntiBug(); c.enabled = false; defense.saveAntiBug(c); return await daddyshy.sendMessage(from, { text: "❌ antibug OFF" }, { quoted: msg }); }',
    '                if (_abSub === "add") {',
    '                    if (!_abNum) return await daddyshy.sendMessage(from, { text: "❌ .antibug add <number|reply>" }, { quoted: msg });',
    '                    defense.addProtection(_abNum);',
    '                    return await daddyshy.sendMessage(from, { text: "✅ protected " + _abNum }, { quoted: msg });',
    '                }',
    '                if (_abSub === "remove" || _abSub === "rm") {',
    '                    if (!_abNum) return await daddyshy.sendMessage(from, { text: "❌ .antibug remove <number>" }, { quoted: msg });',
    '                    const ok = defense.removeProtection(_abNum);',
    '                    return await daddyshy.sendMessage(from, { text: ok ? "✅ removed " + _abNum : "⚠️ not found" }, { quoted: msg });',
    '                }',
    '                if (_abSub === "list") {',
    '                    const nums = defense.listProtection();',
    '                    const cfg = defense.loadAntiBug();',
    '                    const txt = "antibug: " + (cfg.enabled ? "ON" : "OFF") + "\\nprotected: " + nums.length + "\\n\\n" + (nums.length ? nums.join("\\n") : "none");',
    '                    return await daddyshy.sendMessage(from, { text: "```" + txt + "```" }, { quoted: msg });',
    '                }',
    '                return await daddyshy.sendMessage(from, { text: "Usage:\\n.antibug on|off\\n.antibug add <number|reply>\\n.antibug remove <number>\\n.antibug list" }, { quoted: msg });',
    '            }',
    ''
  ].join('\n');
  if (src.includes(insertBefore)) {
    src = src.replace(insertBefore, newCases + insertBefore);
    changes.push('.diagnostics + .antibug commands added');
  }
}

fs.writeFileSync(TARGET, src);
try {
  execSync('node --check daniel.js', { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK');
  changes.forEach(c => console.log('    - ' + c));
  console.log('  ✓ backup: ' + require('path').basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
PJS_EOF
node patch-defense.js

echo ""
echo "verifying"
node --check defense-core.js && echo "  ✓ defense-core.js"
node --check resilience.js && echo "  ✓ resilience.js"
node --check diagnostics.js && echo "  ✓ diagnostics.js"
node --check daniel.js && echo "  ✓ daniel.js"
echo ""
echo "DONE."
echo "New commands:"
echo "  .antibug on|off|add <num>|remove <num>|list"
echo "  .diagnostics"
echo "  .reportban-status  (from earlier hardening)"
echo ""
echo "Bot restart required: pkill -f 'node index.js'; node index.js"
