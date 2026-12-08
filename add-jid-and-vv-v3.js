const fs = require('fs');
const { execSync } = require('child_process');
const path = './daniel.js';
let src = fs.readFileSync(path, 'utf8');
fs.writeFileSync(path + '.pre-jid-vv3', src);
console.log('✅ backup: daniel.js.pre-jid-vv3');

// ---------- PART 1: .jid command ----------
if (src.includes('[JID-CMD-V1]') || src.includes('case "jid"')) {
  console.log('ℹ️ .jid already present, skipping');
} else {
  const switchMarker = 'switch (command) {';
  const switchIdx = src.indexOf(switchMarker);
  if (switchIdx === -1) { console.error('❌ switch not found'); process.exit(1); }
  const braceIdx = src.indexOf('{', switchIdx);
  const jidCase = `
            // [JID-CMD-V1]
            case "jid": {
              const _myJid = sender;
              const _chatJid = from;
              const _isGrp = String(_chatJid).endsWith('@g.us');
              const _info = _isGrp
                ? "📱 *Your JID:*\\n" + _myJid + "\\n\\n👥 *Group JID:*\\n" + _chatJid
                : "📱 *Your JID:*\\n" + _myJid + "\\n\\n💬 *Chat JID:*\\n" + _chatJid;
              if (_isGrp) {
                try {
                  await daddyshy.sendMessage(_myJid, { text: _info });
                  await daddyshy.sendMessage(from, { text: "✅ JID sent to your DM" }, { quoted: msg });
                } catch (e) {
                  await daddyshy.sendMessage(from, { text: "❌ Couldn't DM you (privacy). Here it is:\\n\\n" + _info }, { quoted: msg });
                }
              } else {
                await daddyshy.sendMessage(from, { text: _info }, { quoted: msg });
              }
              break;
            }
`;
  src = src.slice(0, braceIdx + 1) + jidCase + src.slice(braceIdx + 1);
  console.log('✅ .jid case inserted');
}

// ---------- PART 2: VV cache V3 (unique markers, no collision) ----------
if (src.includes('[VV-CACHE-V3-START]')) {
  console.log('ℹ️ VV cache V3 already present');
} else {
  const evMatch = src.match(/(\w+)\.ev\.on\(\s*['"]messages\.upsert['"]/);
  if (!evMatch) { console.error('❌ no .ev.on(messages.upsert) found'); process.exit(1); }
  const sockVar = evMatch[1];
  console.log('✅ socket var:', sockVar);

  const marker = new RegExp(`${sockVar}\\.ev\\.on\\(\\s*['"]messages\\.upsert['"]`);
  const idx = src.search(marker);
  const lineStart = src.lastIndexOf('\n', idx) + 1;

  if (!fs.existsSync('./vv-cache')) fs.mkdirSync('./vv-cache');

  const cacheBlock = `// [VV-CACHE-V3-START]
;(function initVvCache() {
  const _fs = require('fs');
  const _path = require('path');
  const dir = _path.join(__dirname, 'vv-cache');
  if (!_fs.existsSync(dir)) _fs.mkdirSync(dir);
  const indexFile = _path.join(dir, 'index.json');
  global.__vvCache = global.__vvCache || new Map();
  try {
    if (_fs.existsSync(indexFile)) {
      const saved = JSON.parse(_fs.readFileSync(indexFile, 'utf8'));
      for (const [id, meta] of Object.entries(saved)) {
        const f = _path.join(dir, id + '.bin');
        if (_fs.existsSync(f)) global.__vvCache.set(id, { ...meta, buf: _fs.readFileSync(f) });
      }
      console.log('♻️ [VV-CACHE-V3] Loaded', global.__vvCache.size, 'items from disk');
    } else {
      console.log('♻️ [VV-CACHE-V3] Initialized fresh');
    }
  } catch (e) { console.error('vv cache load err:', e.message); }

  function saveMeta() {
    const out = {};
    for (const [id, v] of global.__vvCache) out[id] = { type: v.type, caption: v.caption, ts: v.ts || Date.now() };
    try { _fs.writeFileSync(indexFile, JSON.stringify(out)); } catch (e) {}
  }

  ${sockVar}.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const m of messages || []) {
      try {
        if (!m?.message) continue;
        const wrap = m.message.viewOnceMessage?.message
                  || m.message.viewOnceMessageV2?.message
                  || m.message.viewOnceMessageV2Extension?.message
                  || null;
        const probe = wrap || m.message;
        let inner = null, kind = null;
        if (probe?.imageMessage) { inner = probe.imageMessage; kind = 'image'; }
        else if (probe?.videoMessage) { inner = probe.videoMessage; kind = 'video'; }
        else if (probe?.audioMessage) { inner = probe.audioMessage; kind = 'audio'; }
        if (!inner) continue;
        const isVO = !!wrap || inner.viewOnce === true;
        if (!isVO) continue;

        console.log('📥 [VV-CACHE-V3] detected:', m.key.id, kind);
        const buf = await downloadMediaMessage(
          { key: m.key, message: m.message },
          'buffer', {},
          { logger: pinoLib({ level: 'silent' }), reuploadRequest: ${sockVar}.updateMediaMessage }
        );
        _fs.writeFileSync(_path.join(dir, m.key.id + '.bin'), buf);
        global.__vvCache.set(m.key.id, { buf, type: kind, caption: inner.caption || '', ts: Date.now() });
        saveMeta();
        console.log('✅ [VV-CACHE-V3] cached:', m.key.id, buf.length, 'bytes | total:', global.__vvCache.size);
        if (global.__vvCache.size > 500) {
          const first = global.__vvCache.keys().next().value;
          global.__vvCache.delete(first);
          try { _fs.unlinkSync(_path.join(dir, first + '.bin')); } catch (e) {}
          saveMeta();
        }
      } catch (e) { console.error('[VV-CACHE-V3] err:', m?.key?.id, e.message); }
    }
  });
})();
// [VV-CACHE-V3-END]

`;
  src = src.slice(0, lineStart) + cacheBlock + src.slice(lineStart);
  console.log('✅ VV cache V3 inserted');
}

fs.writeFileSync(path, src);
try {
  execSync('node --check daniel.js', { stdio: 'pipe' });
  console.log('✅ syntax OK');
  console.log('   rollback: cp daniel.js.pre-jid-vv3 daniel.js');
} catch (e) {
  fs.writeFileSync(path, fs.readFileSync(path + '.pre-jid-vv3'));
  console.error('❌ syntax error, rolled back');
  console.error(e.stderr.toString());
  process.exit(1);
}
