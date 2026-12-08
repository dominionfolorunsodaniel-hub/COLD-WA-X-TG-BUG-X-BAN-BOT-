#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")"

echo "[1/3] writing group-guard.js"
cat > group-guard.js << 'GG_EOF'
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
GG_EOF
echo "  ✓ group-guard.js written"

echo "[2/3] patching daniel.js"
cat > patch-guard.js << 'PJS_EOF'
'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-guard-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
const changes = [];

// 1) require group-guard + bot-hardening
if (!src.includes("require('./group-guard')")) {
  const eol = src.indexOf('\n');
  src = src.slice(0, eol + 1)
    + "const groupGuard = require('./group-guard')\n"
    + "const hardeningMod = require('./bot-hardening')\n"
    + src.slice(eol + 1);
  changes.push('require group-guard + bot-hardening');
}

// 2) wrap .reportban with pre-flight + honest logging
const rbPatterns = [
  '            case "reportban": {',
  '            case "reportban":',
  "            case 'reportban': {",
  "            case 'reportban':"
];
let rbFound = false;
for (const p of rbPatterns) {
  const idx = src.indexOf(p);
  if (idx !== -1) {
    if (src.includes('_rbHardeningWired')) { rbFound = true; break; }
    const insertAt = idx + p.length;
    const injection = '\n                /* _rbHardeningWired */\n'
      + '                try {\n'
      + '                    const _rbRate = hardeningMod.rateStatus();\n'
      + '                    if (_rbRate.level === "throttle") {\n'
      + '                        return await daddyshy.sendMessage(from, { text: "⚠️ Bot at throttle limit (" + _rbRate.sendsPerMin + "/min). Reportban aborted to protect account." }, { quoted: msg });\n'
      + '                    }\n'
      + '                    if (_rbRate.level === "warn") {\n'
      + '                        await daddyshy.sendMessage(from, { text: "⚠️ Caution: " + _rbRate.sendsPerMin + "/min. Report signals do NOT terminate accounts — they can flag the REPORTER." }, { quoted: msg });\n'
      + '                    }\n'
      + '                    hardeningMod.noteReportban(String((args[0]||"").replace(/\\D/g,"")), "invoked");\n'
      + '                } catch (e) {}\n';
    src = src.slice(0, insertAt) + injection + src.slice(insertAt);
    rbFound = true;
    changes.push('.reportban wrapped with pre-flight + logging');
    break;
  }
}
if (!rbFound) changes.push('.reportban NOT found — skipped');

// 3) hook messages.upsert listener for group guards
if (!src.includes('__groupGuardHookInstalled')) {
  const evAnchor = 'daddyshy.ev.on(';
  const evIdx = src.indexOf(evAnchor);
  if (evIdx !== -1) {
    const hook = [
      '/* __groupGuardHookInstalled */',
      'daddyshy.ev.on("messages.upsert", async (upd) => {',
      '    if (upd.type !== "notify") return;',
      '    for (const m of upd.messages) {',
      '        if (!m.key || !m.key.remoteJid || !m.key.remoteJid.endsWith("@g.us")) continue;',
      '        if (m.key.fromMe) continue;',
      '        try { await groupGuard.enforce(daddyshy, m, {}); } catch (e) {}',
      '    }',
      '});',
      ''
    ].join('\n');
    src = src.slice(0, evIdx) + hook + src.slice(evIdx);
    changes.push('group-guard listener attached');
  } else {
    changes.push('ev.on anchor NOT found — guard hook skipped');
  }
}

// 4) add .guardstatus command
if (!src.includes('case "guardstatus"')) {
  const insertBefore = '            case "bugs":\n            case "bugmenu": {';
  const newCase = [
    '            case "guardstatus": {',
    '                const _gs = groupGuard.stats();',
    '                const _gsLines = ["Groups configured: " + _gs.groupsConfigured, ""]',
    '                    .concat(Object.entries(_gs.toggles).map(([jid, keys]) => jid.split("@")[0] + ": " + (keys.length ? keys.join(",") : "none")));',
    '                return await daddyshy.sendMessage(from, { text: "```" + _gsLines.join("\\n") + "```" }, { quoted: msg });',
    '            }',
    ''
  ].join('\n');
  if (src.includes(insertBefore)) {
    src = src.replace(insertBefore, newCase + insertBefore);
    changes.push('.guardstatus added');
  } else {
    changes.push('bug menu anchor NOT found — .guardstatus skipped');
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
node patch-guard.js || echo "  ! patch reported errors (see above)"

echo "[3/3] verifying"
node --check group-guard.js && echo "  ✓ group-guard.js valid"
node --check daniel.js && echo "  ✓ daniel.js valid"
node --check bot-hardening.js 2>/dev/null && echo "  ✓ bot-hardening.js valid" || echo "  ℹ bot-hardening.js absent — run add-hardening.sh first for pre-flight to work"
echo ""
echo "DONE."
echo "New: .guardstatus"
echo "Group guards (if any group has them toggled ON): antilink, antispam, antifwd, antibadword"
echo "Reportban now: pre-flight rate check + honest logging via .reportban-status"
echo ""
echo "Enable guards per group with existing toggle commands:"
echo "  .antilink on   .antispam on   .antifwd on   .antibadword on"
echo ""
echo "Restart: node index.js"
