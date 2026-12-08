const fs = require('fs');
const { execSync } = require('child_process');
const path = './daniel.js';
let src = fs.readFileSync(path, 'utf8');

// Backup FIRST
fs.writeFileSync(path + '.pre-vv', src);
console.log('✅ backup: daniel.js.pre-vv');

// ---------- 1. Verify imports exist (added by earlier patcher) ----------
const hasDMM = /downloadMediaMessage[^=]*=[^=]*require\(['"]@whiskeysockets\/baileys['"]\)/.test(src);
const hasPino = /(?:const|let|var)\s+pinoLib\s*=/.test(src);

if (!hasDMM || !hasPino) {
  console.error('❌ Missing required imports (downloadMediaMessage / pinoLib).');
  console.error('   Run the earlier sticker fixer first or tell me.');
  process.exit(1);
}
console.log('✅ imports present (downloadMediaMessage, pinoLib)');

// ---------- 2. Cache block — insert BEFORE the switch ----------
const switchMarker = 'switch (command) {';
const switchIdx = src.indexOf(switchMarker);
if (switchIdx === -1) { console.error('❌ switch marker not found'); process.exit(1); }
let lineStart = src.lastIndexOf('\n', switchIdx) + 1;

const cacheBlock = `
            // === VIEW-ONCE CACHE (auto-added) ===
            try {
              global.__vvCache = global.__vvCache || new Map();
              const _vo = msg.message?.viewOnceMessageV2?.message
                       || msg.message?.viewOnceMessage?.message
                       || null;
              if (_vo) {
                const _inner = _vo.imageMessage
                  ? { type: "image", m: _vo.imageMessage }
                  : _vo.videoMessage
                    ? { type: "video", m: _vo.videoMessage }
                    : null;
                if (_inner) {
                  downloadMediaMessage(
                    { key: msg.key, message: msg.message },
                    "buffer", {},
                    { logger: pinoLib({ level: "silent" }), reuploadRequest: daddyshy.updateMediaMessage }
                  ).then(buf => {
                    global.__vvCache.set(msg.key.id, { buf, type: _inner.type, caption: _inner.m.caption || "" });
                    if (global.__vvCache.size > 200) {
                      const first = global.__vvCache.keys().next().value;
                      global.__vvCache.delete(first);
                    }
                  }).catch(err => console.error("vv cache:", err.message));
                }
              }
            } catch (e) { console.error("vv cache outer:", e.message); }
            // === END VIEW-ONCE CACHE ===

`;

if (src.includes('VIEW-ONCE CACHE (auto-added)')) {
  console.log('ℹ️ cache block already present, skipping');
} else {
  src = src.slice(0, lineStart) + cacheBlock + src.slice(lineStart);
  console.log('✅ cache block inserted');
}

// ---------- 3. Insert .vv and .vv2 cases ----------
const newSwitchIdx = src.indexOf(switchMarker);
const braceIdx = src.indexOf('{', newSwitchIdx);

const vvCases = `
            case "vv": {
              const _ctx = msg.message?.extendedTextMessage?.contextInfo;
              const _qid = _ctx?.stanzaId;
              if (!_qid) return await daddyshy.sendMessage(from, { text: "❌ Reply to a view-once message with .vv" }, { quoted: msg });
              const _cached = global.__vvCache?.get(_qid);
              if (!_cached) return await daddyshy.sendMessage(from, { text: "❌ Not in cache. The bot must be online when the view-once arrives." }, { quoted: msg });
              try {
                if (_cached.type === "image") {
                  await daddyshy.sendMessage(from, { image: _cached.buf, caption: _cached.caption || "👁️ View-once retrieved" }, { quoted: msg });
                } else {
                  await daddyshy.sendMessage(from, { video: _cached.buf, caption: _cached.caption || "👁️ View-once retrieved" }, { quoted: msg });
                }
              } catch (e) { await daddyshy.sendMessage(from, { text: \`❌ \${e.message}\` }, { quoted: msg }); }
              break;
            }

            case "vv2": {
              const _ctx2 = msg.message?.extendedTextMessage?.contextInfo;
              const _qid2 = _ctx2?.stanzaId;
              if (!_qid2) return await daddyshy.sendMessage(from, { text: "❌ Reply to a view-once message with .vv2" }, { quoted: msg });
              const _cached2 = global.__vvCache?.get(_qid2);
              if (!_cached2) return await daddyshy.sendMessage(from, { text: "❌ Not in cache. The bot must be online when the view-once arrives." }, { quoted: msg });
              try {
                if (_cached2.type === "image") {
                  await daddyshy.sendMessage(sender, { image: _cached2.buf, caption: _cached2.caption || "👁️ [vv2]" });
                } else {
                  await daddyshy.sendMessage(sender, { video: _cached2.buf, caption: _cached2.caption || "👁️ [vv2]" });
                }
                await daddyshy.sendMessage(from, { text: "✅ Sent to your DM" }, { quoted: msg });
              } catch (e) {
                await daddyshy.sendMessage(from, { text: \`❌ Couldn't DM you (check privacy settings): \${e.message}\` }, { quoted: msg });
              }
              break;
            }
`;

if (src.includes('case "vv"')) {
  console.log('ℹ️ .vv already present, skipping');
} else {
  src = src.slice(0, braceIdx + 1) + vvCases + src.slice(braceIdx + 1);
  console.log('✅ .vv + .vv2 cases inserted');
}

// ---------- 4. Write + syntax check with auto-rollback ----------
const original = fs.readFileSync(path + '.pre-vv');
fs.writeFileSync(path, src);

try {
  execSync('node --check daniel.js', { stdio: 'pipe' });
  console.log('✅ syntax OK — patched file is valid');
  console.log('   rollback: cp daniel.js.pre-vv daniel.js');
} catch (e) {
  fs.writeFileSync(path, original);
  console.error('❌ SYNTAX ERROR — rolled back automatically. See below:');
  console.error(e.stderr.toString());
  process.exit(1);
}
