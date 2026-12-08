const fs = require('fs');
const { execSync } = require('child_process');
const path = './daniel.js';
let src = fs.readFileSync(path, 'utf8');

fs.writeFileSync(path + '.pre-vvfix', src);
console.log('✅ backup: daniel.js.pre-vvfix');

// 1) Find the socket variable name — look for .ev.on('messages.upsert' or .sendMessage
const evMatch = src.match(/(\w+)\.ev\.on\(\s*['"]messages\.upsert['"]/);
const socketVar = evMatch ? evMatch[1] : 'daddyshy';
console.log('✅ socket variable detected:', socketVar);

// 2) Insert a separate listener right BEFORE the first .ev.on('messages.upsert'
const marker = new RegExp(`${socketVar}\\.ev\\.on\\(\\s*['"]messages\\.upsert['"]`);
const idx = src.search(marker);
if (idx === -1) {
  console.error('❌ Could not find .ev.on("messages.upsert"). Aborting.');
  process.exit(1);
}
const lineStart = src.lastIndexOf('\n', idx) + 1;

const listener = `
// === VIEW-ONCE CACHE LISTENER (auto-added, standalone) ===
${socketVar}.ev.on('messages.upsert', async ({ messages, type }) => {
  if (type !== 'notify') return;
  global.__vvCache = global.__vvCache || new Map();
  for (const m of messages || []) {
    try {
      if (!m?.message) continue;
      let inner = null, kind = null;
      // Unwrap all known view-once wrappers
      const wrap = m.message.viewOnceMessage?.message
                || m.message.viewOnceMessageV2?.message
                || m.message.viewOnceMessageV2Extension?.message
                || null;
      const probe = wrap || m.message;
      if (probe?.imageMessage) { inner = probe.imageMessage; kind = 'image'; }
      else if (probe?.videoMessage) { inner = probe.videoMessage; kind = 'video'; }
      else if (probe?.audioMessage) { inner = probe.audioMessage; kind = 'audio'; }
      if (!inner) continue;

      // Only cache if it's actually view-once OR wrapper was present
      const isViewOnce = !!wrap || inner.viewOnce === true;
      if (!isViewOnce) continue;

      console.log('📥 vv received:', m.key.id, kind, 'from', m.key.participant || m.key.remoteJid);
      const buf = await downloadMediaMessage(
        { key: m.key, message: m.message },
        'buffer', {},
        { logger: pinoLib({ level: 'silent' }), reuploadRequest: ${socketVar}.updateMediaMessage }
      );
      global.__vvCache.set(m.key.id, { buf, type: kind, caption: inner.caption || '' });
      console.log('✅ vv cached:', m.key.id, buf.length, 'bytes | cache size:', global.__vvCache.size);
      if (global.__vvCache.size > 200) {
        global.__vvCache.delete(global.__vvCache.keys().next().value);
      }
    } catch (e) { console.error('vv cache listener err:', e.message); }
  }
});
// === END VIEW-ONCE CACHE LISTENER ===

`;

if (src.includes('VIEW-ONCE CACHE LISTENER (auto-added, standalone)')) {
  console.log('ℹ️ standalone listener already present');
} else {
  src = src.slice(0, lineStart) + listener + src.slice(lineStart);
  console.log('✅ standalone listener inserted');
}

// 3) Also handle audio in .vv / .vv2 (they only handled image/video)
// Replace the .vv image/video if-else with audio support
const oldVVIf = `if (_cached.type === "image") {
                  await daddyshy.sendMessage(from, { image: _cached.buf, caption: _cached.caption || "👁️ View-once retrieved" }, { quoted: msg });
                } else {
                  await daddyshy.sendMessage(from, { video: _cached.buf, caption: _cached.caption || "👁️ View-once retrieved" }, { quoted: msg });
                }`;
const newVVIf = `if (_cached.type === "image") {
                  await daddyshy.sendMessage(from, { image: _cached.buf, caption: _cached.caption || "👁️ View-once retrieved" }, { quoted: msg });
                } else if (_cached.type === "audio") {
                  await daddyshy.sendMessage(from, { audio: _cached.buf, mimetype: "audio/mp4", ptt: true }, { quoted: msg });
                } else {
                  await daddyshy.sendMessage(from, { video: _cached.buf, caption: _cached.caption || "👁️ View-once retrieved" }, { quoted: msg });
                }`;

if (src.includes(oldVVIf)) {
  src = src.replace(oldVVIf, newVVIf);
  console.log('✅ .vv extended to support voice notes');
} else {
  console.log('ℹ️ .vv image/video pattern not found, skipping audio extend (may already be patched)');
}

// 4) Write + syntax check
const original = fs.readFileSync(path + '.pre-vvfix');
fs.writeFileSync(path, src);
try {
  execSync('node --check daniel.js', { stdio: 'pipe' });
  console.log('✅ syntax OK');
  console.log('   rollback: cp daniel.js.pre-vvfix daniel.js');
} catch (e) {
  fs.writeFileSync(path, original);
  console.error('❌ SYNTAX ERROR — auto-rolled back:');
  console.error(e.stderr.toString());
  process.exit(1);
}
