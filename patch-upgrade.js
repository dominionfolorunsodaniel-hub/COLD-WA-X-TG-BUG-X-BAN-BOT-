#!/usr/bin/env node
// patch-upgrade.js — in-place upgrade for .vv/.vv2 + bug menu cache
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const TARGET = path.join(ROOT, 'daniel.js');
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const BACKUP = TARGET + '.bak-' + STAMP;

if (!fs.existsSync(TARGET)) {
  console.error('ERR daniel.js not found in ' + ROOT);
  process.exit(1);
}

let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
console.log('OK backup -> ' + path.basename(BACKUP));

let changed = 0;

// ---------- PATCH 1: imports ----------
if (!src.includes('downloadMediaMessage')) {
  const anchor = src.match(/const\s*\{[^}]*\}\s*=\s*require\(['"]@whiskeysockets\/baileys['"]\)/);
  if (anchor) {
    const stmt = anchor[0];
    if (!stmt.includes('downloadMediaMessage')) {
      const patched = stmt.replace(/\{/, '{ downloadMediaMessage, ');
      src = src.replace(stmt, patched);
      console.log('OK PATCH 1: downloadMediaMessage imported');
      changed++;
    }
  } else {
    const firstReq = src.indexOf("require('@whiskeysockets/baileys')");
    if (firstReq !== -1) {
      const eol = src.indexOf('\n', firstReq);
      src = src.slice(0, eol + 1)
          + "const { downloadMediaMessage } = require('@whiskeysockets/baileys')\n"
          + src.slice(eol + 1);
      console.log('OK PATCH 1: imports appended after first baileys require');
      changed++;
    }
  }
} else {
  console.log('SKIP PATCH 1: already present');
}

if (!src.includes('__vvLogger')) {
  const eol = src.indexOf('\n');
  src = src.slice(0, eol + 1)
      + "const __vvLogger = require('pino')({ level: 'silent' })\n"
      + src.slice(eol + 1);
  console.log('OK PATCH 1b: __vvLogger added');
  changed++;
}

// ---------- PATCH 2: unify .vv / .vv2 ----------
const vvStartMarker = 'case "vv": {';
const vvEndMarker   = 'case "addcmd": {';
const startIdx = src.indexOf(vvStartMarker);
const endIdx   = src.indexOf(vvEndMarker);

if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
  const replacement = [
    'case "vv":',
    'case "vv2": {',
    '    const mode = command === "vv2" ? "dm" : "chat";',
    '    const ctx = msg.message?.extendedTextMessage?.contextInfo;',
    '    const qid = ctx?.stanzaId;',
    '    if (!qid) {',
    '        return await daddyshy.sendMessage(from, { text: "Reply to a view-once message with ." + command }, { quoted: msg });',
    '    }',
    '',
    '    let media = global.__vvCache?.get(qid);',
    '    let source = "cache";',
    '',
    '    if (!media && ctx?.quotedMessage) {',
    '        const wrap = ctx.quotedMessage.viewOnceMessage?.message',
    '                  || ctx.quotedMessage.viewOnceMessageV2?.message',
    '                  || ctx.quotedMessage.viewOnceMessageV2Extension?.message',
    '                  || ctx.quotedMessage;',
    '        const target = wrap.imageMessage || wrap.videoMessage || wrap.audioMessage;',
    '        if (target) {',
    '            try {',
    '                const buf = await downloadMediaMessage(',
    '                    { message: wrap, key: { id: qid, remoteJid: from, fromMe: false } },',
    '                    "buffer", {}, { logger: __vvLogger }',
    '                );',
    '                media = {',
    '                    buf,',
    '                    type: wrap.imageMessage ? "image" : wrap.videoMessage ? "video" : "audio",',
    '                    caption: target.caption || ""',
    '                };',
    '                source = "live";',
    '                if (global.__vvCache) global.__vvCache.set(qid, media);',
    '            } catch (e) {}',
    '        }',
    '    }',
    '',
    '    if (!media) {',
    '        return await daddyshy.sendMessage(from, {',
    '            text: "View-once not retrievable. Cache miss + no live copy. Bot must be online when it arrives. ID: " + qid',
    '        }, { quoted: msg });',
    '    }',
    '',
    '    const dest = mode === "dm" ? sender : from;',
    '    try {',
    '        if (media.type === "image") {',
    '            await daddyshy.sendMessage(dest, { image: media.buf, caption: media.caption || "View-once retrieved" });',
    '        } else if (media.type === "audio") {',
    '            await daddyshy.sendMessage(dest, { audio: media.buf, mimetype: "audio/mp4", ptt: true });',
    '        } else {',
    '            await daddyshy.sendMessage(dest, { video: media.buf, caption: media.caption || "View-once retrieved" });',
    '        }',
    '        if (mode === "dm") {',
    '            await daddyshy.sendMessage(from, { text: "Sent to your DM" }, { quoted: msg });',
    '        }',
    '    } catch (e) {',
    '        await daddyshy.sendMessage(from, { text: "ERR " + e.message }, { quoted: msg });',
    '    }',
    '    break;',
    '}',
    '',
    '            '
  ].join('\n');
  src = src.slice(0, startIdx) + replacement + src.slice(endIdx);
  console.log('OK PATCH 2: .vv/.vv2 unified');
  changed++;
} else {
  console.log('SKIP PATCH 2: markers not found');
}

// ---------- PATCH 3: bug menu media cache ----------
const mediaLine = 'const preparedMenuMedia = await prepareWAMessageMedia(';
if (src.includes(mediaLine) && !src.includes('global.__bugMenuMedia')) {
  const medIdx = src.indexOf(mediaLine);
  const medEnd = src.indexOf(');', medIdx);
  if (medEnd !== -1) {
    const originalBlock = src.slice(medIdx, medEnd + 2);
    const cachedBlock = 'if (!global.__bugMenuMedia) {\n                    '
      + originalBlock.replace('const preparedMenuMedia = ', 'global.__bugMenuMedia = ')
      + '\n                }\n                const preparedMenuMedia = global.__bugMenuMedia;';
    src = src.slice(0, medIdx) + cachedBlock + src.slice(medEnd + 2);
    console.log('OK PATCH 3: bug menu media cached');
    changed++;
  }
} else {
  console.log('SKIP PATCH 3: already cached or not found');
}

// ---------- PATCH 4: remove debug log ----------
if (src.includes('console.log("[DEBUG] ENTERED BUG MENU");')) {
  src = src.replace(/[ \t]*console\.log\("\[DEBUG\] ENTERED BUG MENU"\);\n?/g, '');
  console.log('OK PATCH 4: debug log removed');
  changed++;
} else {
  console.log('SKIP PATCH 4: log already absent');
}

// ---------- WRITE + VERIFY ----------
if (changed === 0) {
  console.log('Nothing to patch — all upgrades already applied.');
  process.exit(0);
}

fs.writeFileSync(TARGET, src);
console.log('writing daniel.js ...');

try {
  execSync('node --check daniel.js', { cwd: ROOT, stdio: 'pipe' });
  console.log('SYNTAX OK — ' + changed + ' patch(es) applied');
  console.log('backup: ' + path.basename(BACKUP));
  console.log('rollback: cp "' + BACKUP + '" daniel.js');
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
