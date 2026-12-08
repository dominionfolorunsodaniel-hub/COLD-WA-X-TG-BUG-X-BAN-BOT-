const fs = require('fs');
const { execSync } = require('child_process');
const path = './daniel.js';
let src = fs.readFileSync(path, 'utf8');
fs.writeFileSync(path + '.pre-vvpersist', src);
console.log('✅ backup: daniel.js.pre-vvpersist');

// Ensure cache dir exists
if (!fs.existsSync('./vv-cache')) fs.mkdirSync('./vv-cache');

// Find socket var
const evMatch = src.match(/(\w+)\.ev\.on\(\s*['"]messages\.upsert['"]/);
const sockVar = evMatch ? evMatch[1] : 'daddyshy';

// Find first .ev.on('messages.upsert'
const marker = new RegExp(`${sockVar}\\.ev\\.on\\(\\s*['"]messages\\.upsert['"]`);
const idx = src.search(marker);
if (idx === -1) { console.error('❌ upsert not found'); process.exit(1); }
const lineStart = src.lastIndexOf('\n', idx) + 1;

// Build persistent cache loader + listener
const persistBlock = `
// === PERSISTENT VIEW-ONCE CACHE (auto-added) ===
const __vvDir = require('path').join(__dirname, 'vv-cache');
if (!require('fs').existsSync(__vvDir)) require('fs').mkdirSync(__vvDir);
const __vvIndex = require('path').join(__vvDir, 'index.json');
global.__vvCache = new Map();
try {
  if (require('fs').existsSync(__vvIndex)) {
    const saved = JSON.parse(require('fs').readFileSync(__vvIndex, 'utf8'));
    for (const [id, meta] of Object.entries(saved)) {
      const f = require('path').join(__vvDir, id + '.bin');
      if (require('fs').existsSync(f)) {
        global.__vvCache.set(id, { ...meta, buf: require('fs').readFileSync(f) });
      }
    }
    console.log('♻️ Loaded', global.__vvCache.size, 'cached view-onces from disk');
  }
} catch (e) { console.error('vv cache load err:', e.message); }

function __vvSaveMeta() {
  const out = {};
  for (const [id, v] of global.__vvCache) {
    out[id] = { type: v.type, caption: v.caption, ts: v.ts || Date.now() };
  }
  try { require('fs').writeFileSync(__vvIndex, JSON.stringify(out)); } catch (e) {}
}

${sockVar}.ev.on('messages.upsert', async ({ messages, type }) => {
  if (type !== 'notify') return;
  for (const m of messages || []) {
    try {
      if (!m?.message) continue;
      let inner = null, kind = null;
      const wrap = m.message.viewOnceMessage?.message
                || m.message.viewOnceMessageV2?.message
                || m.message.viewOnceMessageV2Extension?.message
                || null;
      const probe = wrap || m.message;
      if (probe?.imageMessage) { inner = probe.imageMessage; kind = 'image'; }
      else if (probe?.videoMessage) { inner = probe.videoMessage; kind = 'video'; }
      else if (probe?.audioMessage) { inner = probe.audioMessage; kind = 'audio'; }
      if (!inner) continue;
      const isVO = !!wrap || inner.viewOnce === true;
      if (!isVO) continue;

      console.log('📥 vv detected:', m.key.id, kind);
      const buf = await downloadMediaMessage(
        { key: m.key, message: m.message },
        'buffer', {},
        {
          logger: pinoLib({ level: 'silent' }),
          reuploadRequest: ${sockVar}.updateMediaMessage
        }
      );
      const file = require('path').join(__vvDir, m.key.id + '.bin');
      require('fs').writeFileSync(file, buf);
      global.__vvCache.set(m.key.id, { buf, type: kind, caption: inner.caption || '', ts: Date.now() });
      __vvSaveMeta();
      console.log('✅ vv cached:', m.key.id, buf.length, 'bytes | total:', global.__vvCache.size);
      if (global.__vvCache.size > 500) {
        const first = global.__vvCache.keys().next().value;
        global.__vvCache.delete(first);
        try { require('fs').unlinkSync(require('path').join(__vvDir, first + '.bin')); } catch (e) {}
        __vvSaveMeta();
      }
    } catch (e) { console.error('vv cache err:', m?.key?.id, e.message); }
  }
});
// === END PERSISTENT VIEW-ONCE CACHE ===

`;

if (src.includes('PERSISTENT VIEW-ONCE CACHE')) {
  console.log('ℹ️ persistent cache already present');
} else {
  src = src.slice(0, lineStart) + persistBlock + src.slice(lineStart);
  fs.writeFileSync(path, src);
  try {
    execSync('node --check daniel.js', { stdio: 'pipe' });
    console.log('✅ persistent cache inserted, syntax OK');
  } catch (e) {
    fs.writeFileSync(path, fs.readFileSync(path + '.pre-vvpersist'));
    console.error('❌ syntax error, rolled back');
    process.exit(1);
  }
}
