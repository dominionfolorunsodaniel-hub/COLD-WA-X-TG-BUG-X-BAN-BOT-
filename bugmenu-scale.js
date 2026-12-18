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
        _makeRow('Blank','ʙʟᴀɴᴋ ʙᴜɢ','Crash / freeze / perma','.bugmenu blank'),
        _makeRow('Perma','ᴘᴇʀᴍᴀ ʙᴜɢ','Persistent background bug','.bugmenu perma'),
        _makeRow('Invisible','ɪɴᴠɪꜱɪʙʟᴇ ʙᴜɢꜱ','Platform-tagged hidden exploits','.bugmenu invisible')
      ]}]
    })},
    { name: 'quick_reply', buttonParamsJson: JSON.stringify({
      title: 'ᴀᴄᴛɪᴏɴꜱ',
      sections: [{ title: 'ᴀᴄᴛɪᴏɴꜱ', rows: [
        _makeRow('Report','ʀᴇᴘᴏʀᴛ ʙᴀɴ','Loop reports until target down','.reportban'),
        _makeRow('ReportList','ʀᴇᴘᴏʀᴛ ʟɪꜱᴛ','Active report loops','.reportban-list'),
        _makeRow('SilentBan','ꜱɪʟᴇɴᴛ ʙᴀɴ','Temp ban + report spam','.silentban'),
        _makeRow('Check','ᴄʜᴇᴄᴋ','Full number health check','.check')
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
  let teks = (typeof _tabTexts === 'function')
    ? _tabTexts(tab, stats)
    : (_tabTexts[tab] || '');
  if (tab !== 'home' && typeof TABS_TEXT !== 'undefined' && TABS_TEXT[tab]) {
    teks = TABS_TEXT[tab];
  } else if (!teks || teks.length < 10) {
    teks = (typeof TABS_TEXT !== 'undefined' && TABS_TEXT[tab]) || '';
  }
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
  const tabs = ['home','android','ios','group','extra','perma','blank','invisible'];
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
  if (!['home','android','ios','group','extra','perma','blank','invisible'].includes(tab)) tab = 'home';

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

// ---- built-in tab texts (used for all non-home tabs) ----
const TABS_TEXT = {
  android: `╔⛧ \`ᴀɴᴅʀᴏɪᴅ ʙᴜɢꜱ\`
⛧ .x-ᴅᴇʟᴀʏ <ɴᴜᴍʙᴇʀ>
⛧ .x-ʙʟᴀɴᴋ <ɴᴜᴍʙᴇʀ>
⛧ .xᴛᴏʀᴛ-ᴜɪ <ɴᴜᴍʙᴇʀ>
⛧ .x-ᴄʀᴀꜱʜ <ɴᴜᴍʙᴇʀ>
╚═⛧ 666 ⛧═╝
ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  ios: `╔⛧ \`ɪᴏꜱ ʙᴜɢꜱ\`
⛧ .ɪᴏꜱ-ᴅᴇʟᴀʏ <ɴᴜᴍʙᴇʀ>
⛧ .ᴄʀᴀꜱʜ-ɪᴏꜱ <ɴᴜᴍʙᴇʀ>
⛧ .ɪᴏꜱ-ꜰʀᴇᴇᴢᴇ <ɴᴜᴍʙᴇʀ>
╚═⛧ 666 ⛧═╝
ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  group: `╔⛧ \`ɢʀᴏᴜᴘ ʙᴜɢꜱ\`
⛧ .x-ɢᴄ <ɢʀᴏᴜᴘɪᴅ>
⛧ .x-ɢᴄ-ᴄʀᴀꜱʜ <ɢʀᴏᴜᴘɪᴅ>
⛧ .x-ɢᴄ-ꜰʀᴇᴇᴢᴇ <ɢʀᴏᴜᴘɪᴅ>
╚═⛧ 666 ⛧═╝
ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  extra: `╔⛧ \`ᴇxᴛʀᴀ ᴄᴏᴍᴍᴀɴᴅꜱ\`
⛧ .x-ᴄʀᴀꜱʜ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
⛧ .ɪᴏꜱ-ꜰʀᴇᴇᴢᴇ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
╚═⛧ 666 ⛧═╝

╔⛧ \`ɢᴄ ᴄᴏᴍᴍᴀɴᴅꜱ\`
⛧ .x-ɢᴄ <ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
⛧ .x-ɢᴄ-ᴄʀᴀꜱʜ <ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
⛧ .x-ɢᴄ-ꜰʀᴇᴇᴢᴇ <ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
⛧ .ɢᴄ-ᴏᴡɴᴇʀ-ʙᴀɴ <ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ] [ꜱᴛᴀɢɢᴇʀ]
╚═⛧ 666 ⛧═╝

╔⛧ \`ʙᴀɴ / ᴋɪᴄᴋ\`
⛧ .ʙᴀɴ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ] [ᴅᴜʀ] [ʀᴇᴀꜱᴏɴ]
⛧ .ʙᴀɴ ᴜɴʙᴀɴ <ɴᴜᴍʙᴇʀ>
⛧ .ᴋɪᴄᴋ @ᴜꜱᴇʀ
╚═⛧ 666 ⛧═╝

╔⛧ \`ᴘᴇʀᴍᴀ ʙᴜɢ\`
⛧ .ᴘᴇʀᴍᴀ-ʙᴜɢ <ɴᴜᴍʙᴇʀ|ɢᴄɪᴅ>
⛧ .ꜱᴛᴏᴘ-ʙᴜɢ <ʟᴀʙᴇʟ>
⛧ .ᴘᴇʀᴍᴀ-ʟɪꜱᴛ
╚═⛧ 666 ⛧═╝

╔⛧ \`ꜱᴄᴀʟɪɴɢ\`
100→5ᴍ · 250→30ᴍ · 500→1ʜ
750→1ʜ30ᴍ · 1000→2ʜ · ᴀᴜᴛᴏ→ʀᴇᴀᴄʜ×10
╚═⛧ 666 ⛧═╝

ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  blank: `╔⛧ \`ʙʟᴀɴᴋ ʙᴜɢ\`
⛧ .blankcrash <num> [count] — WhatsApp hook (swipe dead)
⛧ .blankfreeze <num> [count] — Whole-phone freeze
⛧ .blankperma <num> — Persist until victim reboots
⛧ .blankstop <id|all> — Kill running job
⛧ .blanklist — Active jobs
⛧ .perm-blankclick <num> — Newsletter click-bomb (perma)
⛧ .lock-target <num> — Freeze target client (perma)
⛧ .call-bomb <num> — Ring + poll storm (perma)
⛧ .combo-kill <num> — Blankcrash + call + poll combo
⛧ .combo-kill-status — List active combos
⛧ .call-bomb-status — List active call-bombs
⛧ .lock-target-status — List active lock jobs
⛧ .perm-blankclick-status — List active click jobs
╚═⛧ 666 ⛧═╝
count 1-1000 · 1000 = 2h · perma = no cap
ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  perma: `╔⛧ \`ᴘᴇʀᴍᴀ ʙᴜɢ\`
⛧ .ᴘᴇʀᴍᴀ-ʙᴜɢ <ɴᴜᴍʙᴇʀ|ɢᴄɪᴅ>
⛧ .ꜱᴛᴏᴘ-ʙᴜɢ <ʟᴀʙᴇʟ>
⛧ .ᴘᴇʀᴍᴀ-ʟɪꜱᴛ
╚═⛧ 666 ⛧═╝

30ꜱ ᴛɪᴄᴋ · 1000 ʀᴇᴘᴏʀᴛꜱ/ᴛɪᴄᴋ
ᴍᴀx 2ʜ · ᴘᴇʀꜱɪꜱᴛꜱ ᴀᴄʀᴏꜱꜱ ʀᴇꜱᴛᴀʀᴛ

ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ

│ ╔───── 💀 ʀᴇᴀᴘᴇʀ ᴍᴏᴅᴜʟᴇ ─────╗
│ │ .reaper-start <num> — Ban loop
│ │ .reaper-stop — Kill reaper
│ │ .reaper-status — Live stats
│ ╚──────────────────────────────╝

│ ╔───── ⚡ ᴄʟᴏꜱᴇ ᴍᴏᴅᴜʟᴇ ─────╗
│ │ .dm-close <num|reply> — DM close
│ │ .grp-close — Group close
│ │ .loop-status — Live stats
│ │ .loop-stop — Kill loop
│ │ .payload-list — 12 payloads
│ ╚──────────────────────────────╝

│ ╔──── 💀 ꜱᴛɪᴄᴋᴇʀʙᴏᴍʙ ────╗
│ │ .sbomb-start <num> — DM
│ │ .sbomb-grp — Group
│ │ .sbomb-stop — Kill
│ │ .sbomb-status — Stats
│ │ .sbomb-variants — List
│ ╚─────────────────────────╝

│ ╔──── 🛡️ ꜱᴀꜰᴇ ᴍᴏᴅᴇ ────╗
│ │ .safe-on — Enable guards
│ │ .safe-off — Disable guards
│ │ .safe-config — Show config
│ │ .safe-preflight — Test
│ ╚───────────────────────╝

│ ╔──── 🔒 ꜱɪʟᴇɴᴄᴇ (ᴏᴛᴘ) ────╗
│ │ .silence <num> — OTP+call flood
│ │ .silence-stop — Unlock target
│ │ .silence-status — Live stats
│ ╚───────────────────────────╝`
};


// ---- INVISIBLE TAB (injected) ----
try {
  if (typeof TABS_TEXT === 'object' && TABS_TEXT && !TABS_TEXT['invisible']) {
    TABS_TEXT['invisible'] = [
      '╔──( ɪɴᴠɪꜱɪʙʟᴇ ʙᴜɢꜱ )──╗',
      '║⛧ ᴘʟᴀᴛꜰᴏʀᴍ-ᴛᴀɢɢᴇᴅ',
      '╚═⛧ 666 ⛧═╝',
      '',
      '*[ANDROID] — 3*',
      '• .android.ghosttext <text>',
      '  1-sec ephemeral text',
      '• .android.ghost',
      '  extended typing loop',
      '• .android.bomb (reply)',
      '  reaction flood on quoted msg',
      '',
      '*[iOS] — 3*',
      '• .ios.hollow <text>',
      '  fake quoted reply',
      '• .ios.poll <question>',
      '  silent poll, no tally',
      '• .ios.vanish <text>',
      '  silent 1-sec ephemeral',
      '',
      '*[GROUP — both OS] — 3*',
      '• .group.haunt <name>',
      '  group name flip, reverts 90s',
      '• .group.presence',
      '  composing broadcast',
      '• .group.watch',
      '  subscribe all members',
      ''
    ].join('\n');
  }
} catch (_) {}
