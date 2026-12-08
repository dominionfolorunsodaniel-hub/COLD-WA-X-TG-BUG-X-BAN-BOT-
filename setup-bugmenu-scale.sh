#!/data/data/com.termux/files/usr/bin/bash
set -e
cd "$(dirname "$0")"

echo "[1/3] writing bugmenu-scale.js"
cat > bugmenu-scale.js << 'MOD_EOF'
'use strict';
// bugmenu-scale.js — concurrency-safe cached bug menu
// Same framework, same entries, just cached + deduped + memoized.
const { proto, prepareWAMessageMedia, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const fs = require('fs-extra');
const path = require('path');

const BAN_REG_PATH = path.join(process.cwd(), 'bans.json');

// ---- state ----
let _tabTexts = {};          // tabKey -> rendered string (with live bugStats)
let _tabStatic = {};         // tabKey -> static text without stats (fallback)
const _blobs = new Map();    // tabKey -> Buffer (encoded proto)
const _building = new Map(); // tabKey -> Promise
const _cooldown = new Map(); // jid -> lastMs
const _statsCache = { data: null, ts: 0 };
const STATS_TTL = 30000;     // 30s memo
const COOLDOWN_MS = 1200;
let _mediaReady = null;
let _imgUrl = '';
let _shortTitle = 'ᑕOᗪEᗪ ᗷᑌG';

// ---- helpers ----
function _loadBans() {
  try { return fs.readJsonSync(BAN_REG_PATH) || {}; }
  catch { return {}; }
}
function _bugStats() {
  const now = Date.now();
  if (_statsCache.data && (now - _statsCache.ts) < STATS_TTL) return _statsCache.data;
  try {
    const b = _loadBans();
    const jids = Object.keys(b);
    const t = Date.now();
    const active = jids.filter(j => !b[j].expiresAt || b[j].expiresAt > t);
    const data = { total: jids.length, active: active.length, expired: jids.length - active.length };
    _statsCache.data = data;
    _statsCache.ts = now;
    return data;
  } catch { return { total: 0, active: 0, expired: 0 }; }
}
function _makeRow(header, title, desc, id) { return { header, title, description: desc, id }; }
function _buildButtons() {
  return [
    { name: 'quick_reply', buttonParamsJson: JSON.stringify({
      title: 'ɴᴀᴠ',
      sections: [{ title: 'ʙᴜɢ ᴛᴀʙꜱ', rows: [
        _makeRow('Home','ʜᴏᴍᴇ','Bug menu home','.bugmenu home'),
        _makeRow('Android','ᴀɴᴅʀᴏɪᴅ ʙᴜɢꜱ','Android exploits','.bugmenu android'),
        _makeRow('iOS','ɪᴏꜱ ʙᴜɢꜱ','iOS exploits','.bugmenu ios'),
        _makeRow('Group','ɢʀᴏᴜᴘ ʙᴜɢꜱ','Group exploits','.bugmenu group'),
        _makeRow('Extra','ᴇxᴛʀᴀ','Ban / kick / utilities','.bugmenu extra'),
        _makeRow('Perma','ᴘᴇʀᴍᴀ ʙᴜɢ','Persistent background bug','.bugmenu perma')
      ]}]
    })},
    { name: 'quick_reply', buttonParamsJson: JSON.stringify({
      title: 'ᴀᴄᴛɪᴏɴꜱ',
      sections: [{ title: 'ᴀᴄᴛɪᴏɴꜱ', rows: [
        _makeRow('Report','ʀᴇᴘᴏʀᴛ ʙᴀɴ','Loop reports until target down','.reportban'),
        _makeRow('ReportList','ʀᴇᴘᴏʀᴛ ʟɪꜱᴛ','Active report loops','.reportban-list'),
        _makeRow('SilentBan','ꜱɪʟᴇɴᴛ ʙᴀɴ','Temp ban + report spam','.silentban'),
        _makeRow('CheckNum','ᴄʜᴇᴄᴋ ɴᴜᴍʙᴇʀ','Number health score','.checknum')
      ]}]
    })},
    { name: 'quick_reply', buttonParamsJson: JSON.stringify({
      title: 'ᴍᴇɴᴜ',
      sections: [{ title: 'Menu', rows: [_makeRow('Menu','Open Menu','Return to general menu','.menu')] }]
    })},
    { name: 'quick_reply', buttonParamsJson: JSON.stringify({
      title: 'ᴍᴀɪɴ ᴍᴇɴᴜ',
      sections: [{ title: 'Main Menu', rows: [_makeRow('Main Menu','Open Main Menu','Return to main menu','.mainmenu')] }]
    })}
  ];
}

// ---- text injection (called once from daniel.js) ----
function setRenderer(renderFn, imgUrl, shortTitle) {
  _tabTexts = renderFn;            // renderFn(tab, bugStats) -> string
  _imgUrl = imgUrl || '';
  if (shortTitle) _shortTitle = shortTitle;
}

// ---- build one tab blob ----
async function _buildBlob(tab, sock) {
  if (!_mediaReady) {
    _mediaReady = await prepareWAMessageMedia(
      { image: { url: _imgUrl } },
      { upload: sock.waUploadToServer }
    );
  }
  const stats = _bugStats();
  const teks = (typeof _tabTexts === 'function')
    ? _tabTexts(tab, stats)
    : (_tabTexts[tab] || '');
  const buttons = _buildButtons();
  const interactiveMessage = proto.Message.InteractiveMessage.create({
    header: proto.Message.InteractiveMessage.Header.create({
      title: _shortTitle,
      hasMediaAttachment: true,
      imageMessage: _mediaReady.imageMessage
    }),
    body: proto.Message.InteractiveMessage.Body.create({ text: teks }),
    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
      messageParamsJson: JSON.stringify({ name: 'main_menu', paramsJson: { screen: 'main_menu', buttons } })
    })
  });
  const wrapper = { viewOnceMessage: { message: {
    messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
    interactiveMessage
  }}};
  const bytes = proto.Message.encode(proto.Message.fromObject(wrapper)).finish();
  return bytes;
}

async function prebuild(sock, imgUrl) {
  if (imgUrl) _imgUrl = imgUrl;
  const tabs = ['home','android','ios','group','extra','perma'];
  let n = 0;
  for (const tab of tabs) {
    if (_blobs.has(tab)) continue;
    const bytes = await _buildBlob(tab, sock);
    _blobs.set(tab, bytes);
    n++;
  }
  return n;
}

async function send(sock, from, msg, senderJid, tab, quoted) {
  tab = (tab || 'home').toLowerCase();
  if (!['home','android','ios','group','extra','perma'].includes(tab)) tab = 'home';

  const now = Date.now();
  const last = _cooldown.get(senderJid) || 0;
  if (now - last < COOLDOWN_MS) return { throttled: true };
  _cooldown.set(senderJid, now);

  // invalidate blobs if stats are stale (bugStats changed after 30s)
  const stats = _bugStats();
  if (stats._stale || !_blobs.has(tab)) {
    if (!_building.has(tab)) {
      const p = _buildBlob(tab, sock);
      _building.set(tab, p);
      try {
        const bytes = await p;
        _blobs.set(tab, bytes);
      } finally {
        _building.delete(tab);
      }
    } else {
      await _building.get(tab);
    }
  }

  const bytes = _blobs.get(tab);
  if (!bytes) throw new Error('menu blob missing for tab ' + tab);

  const decoded = proto.Message.decode(bytes);
  const waMsg = generateWAMessageFromContent(from, decoded, {
    userJid: sock.user.id,
    quoted: quoted || msg
  });
  await sock.relayMessage(from, waMsg.message, { messageId: waMsg.key.id });
  return { ok: true, tab };
}

// invalidate all blobs (call after ban changes if you want live stats)
function invalidate() { _blobs.clear(); _statsCache.ts = 0; }
function stats() {
  return {
    cached: [..._blobs.keys()],
    building: [..._building.keys()],
    cooldownUsers: _cooldown.size,
    statsAge: Date.now() - _statsCache.ts
  };
}

module.exports = { setRenderer, prebuild, send, invalidate, stats };
MOD_EOF
echo "  ✓ bugmenu-scale.js written"

echo "[2/3] patching daniel.js"
cat > patch-bugmenu.js << 'PATCH_EOF'
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const TARGET = path.join(__dirname, 'daniel.js');
const BACKUP = TARGET + '.bak-bugmenu-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
let changes = [];

// 1) require at top
if (!src.includes("require('./bugmenu-scale')")) {
  const eol = src.indexOf('\n');
  src = src.slice(0, eol + 1) + "const bugMenuScale = require('./bugmenu-scale')\n" + src.slice(eol + 1);
  changes.push('require added');
}

// 2) replace the case body
const startMark = '            case "bugs":\n            case "bugmenu": {';
const endMark = '            }\n            break\n';
const sIdx = src.indexOf(startMark);
if (sIdx === -1) { console.error('ERR: case start marker not found'); process.exit(1); }
// find the break after this case
const afterStart = sIdx + startMark.length;
const eIdx = src.indexOf('            }\n            break', afterStart);
if (eIdx === -1) { console.error('ERR: case end marker not found'); process.exit(1); }
const caseEnd = eIdx + '            }\n            break'.length;

const replacement = [
  '            case "bugs":',
  '            case "bugmenu": {',
  '                if (!isUserOwner && !isUserSudo) {',
  '                    return await daddyshy.sendMessage(from, { text: "🔒 *ʙᴜɢ ᴍᴇɴᴜ ɪꜱ ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ*" }, { quoted: msg })',
  '                }',
  '                const tab = (args[0] || "home").toLowerCase();',
  '                if (!global.__bugMenuWired) {',
  '                    global.__bugMenuWired = true;',
  '                    global.__bugMenuImg = (typeof IMG !== "undefined") ? IMG : "";',
  '                    bugMenuScale.setRenderer(function (t, s) {',
  '                        const HOME = "╭──( ᑕOᗪEᗪ ᗷᑌG ᐯ2 )──╮\\n║友 ☇ ᴏᴡɴᴇʀ : ᴅᴀᴅᴅʏ ᴄᴏʟᴅ\\n│友 ☇ ᴜꜱᴇʀ : " + pushName + "\\n║友 ☇ ᴘʀᴇꜰɪx : [ " + prefix + " ]\\n│友 ☇ ᴠᴇʀꜱɪᴏɴ : ᴠ2.0.0\\n╰━━━━━━━━━━━━━━⬣\\n\\n╭─( ʙᴀɴ ꜱᴛᴀᴛꜱ )─╮\\n│ ᴛᴏᴛᴀʟ : " + s.total + "\\n│ ᴀᴄᴛɪᴠᴇ : " + s.active + "\\n│ ᴇxᴘɪʀᴇᴅ : " + s.expired + "\\n╰━━━━━━━━━━━━━━⬣\\n\\nᴛᴀᴘ ᴀ ᴛᴀʙ ʙᴇʟᴏᴡ ☟";',
  '                        const TABS = global.__bugMenuTabs || {};',
  '                        return TABS[t] || HOME;',
  '                    }, (typeof IMG !== "undefined") ? IMG : "", "ᑕOᗪEᗪ ᗷᑌG");',
  '                }',
  '                try {',
  '                    const r = await bugMenuScale.send(daddyshy, from, msg, String(sender), tab, msg);',
  '                    if (r && r.throttled) return;',
  '                } catch (e) {',
  '                    await daddyshy.sendMessage(from, { text: "ERR menu: " + e.message }, { quoted: msg });',
  '                }',
  '                break',
  '            }',
  '            break'
].join('\n');

src = src.slice(0, sIdx) + replacement + src.slice(caseEnd);
changes.push('case body replaced');

// 3) hoist TAB_TEXTS into global.__bugMenuTabs before the switch
if (!src.includes('global.__bugMenuTabs =')) {
  const tabStart = src.indexOf('                const TABS = {');
  if (tabStart !== -1) {
    // find matching close of TABS object — first "\n                }" after start
    const tabEnd = src.indexOf('\n                }', tabStart);
    if (tabEnd !== -1) {
      const tabsBlock = src.slice(tabStart, tabEnd + '\n                }'.length);
      const hoisted = tabsBlock
        .replace('                const TABS = {', '                global.__bugMenuTabs = {')
        ;
      // insert hoisted block right before "const teks = TABS[tab] || HOME"
      // but wait — we already removed that line. Insert before the old "const HOME = `"
      const homeMarker = '                const HOME = `';
      const hIdx = src.indexOf(homeMarker);
      if (hIdx !== -1) {
        src = src.slice(0, hIdx) + hoisted + '\n\n' + src.slice(hIdx);
        changes.push('TABS hoisted to global.__bugMenuTabs');
      }
    }
  }
}

// 4) prebuild hook
if (!src.includes('bugMenuScale.prebuild')) {
  const anchor = src.indexOf('daddyshy.ev.on(');
  if (anchor !== -1) {
    const hook = 'setTimeout(function () {\n' +
      '    bugMenuScale.prebuild(daddyshy, (typeof IMG !== "undefined") ? IMG : "")\n' +
      '        .then(function (n) { console.log("[BUGMENU] prebuilt", n, "tabs") })\n' +
      '        .catch(function (e) { console.log("[BUGMENU] prebuild err:", e.message) });\n' +
      '}, 5000);\n\n';
    src = src.slice(0, anchor) + hook + src.slice(anchor);
    changes.push('prebuild hook scheduled');
  }
}

fs.writeFileSync(TARGET, src);
try {
  execSync('node --check daniel.js', { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK — ' + changes.length + ' changes: ' + changes.join(', '));
  console.log('  ✓ backup: ' + path.basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
PATCH_EOF
echo "  ✓ patch-bugmenu.js written"

echo "[3/3] applying patch"
node patch-bugmenu.js

echo ""
echo "DONE. Restart with: node index.js"
