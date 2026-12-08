const fs = require('fs');
const { execSync } = require('child_process');
const path = './daniel.js';
let src = fs.readFileSync(path, 'utf8');
fs.writeFileSync(path + '.pre-imgfallback', src);
console.log('✅ backup: daniel.js.pre-imgfallback');

// Find socket var
const evMatch = src.match(/(\w+)\.ev\.on\(\s*['"]messages\.upsert['"]/);
const sockVar = evMatch ? evMatch[1] : 'daddyshy';
console.log('✅ socket var:', sockVar);

// Insert right after the socket is created — find "const ${sockVar} = makeWASocket" or similar
// Safer: insert right before first .ev.on("messages.upsert"
const marker = new RegExp(`${sockVar}\\.ev\\.on\\(\\s*['"]messages\\.upsert['"]`);
const idx = src.search(marker);
if (idx === -1) { console.error('❌ upsert marker not found'); process.exit(1); }
const lineStart = src.lastIndexOf('\n', idx) + 1;

const resilience = `
// === IMAGE FALLBACK (auto-added): catch URL timeouts, send text-only ===
if (!${sockVar}.__origSendMessage) {
  ${sockVar}.__origSendMessage = ${sockVar}.sendMessage.bind(${sockVar});
  ${sockVar}.sendMessage = async function(jid, content, ...rest) {
    try {
      return await ${sockVar}.__origSendMessage(jid, content, ...rest);
    } catch (e) {
      const isNetErr = e?.code === 'UND_ERR_CONNECT_TIMEOUT'
                    || e?.code === 'ENOTFOUND'
                    || e?.code === 'ECONNREFUSED'
                    || /fetch failed|timeout/i.test(e?.message || '');
      const hasRemoteImage = content?.image?.url || content?.video?.url;
      if (isNetErr && hasRemoteImage) {
        console.log('⚠️ Image fetch failed, sending text-only fallback');
        const fallback = { ...content };
        delete fallback.image;
        delete fallback.video;
        const cap = content.caption || '';
        fallback.text = cap ? cap + '\\n\\n[Image unavailable]' : '[Image unavailable]';
        delete fallback.caption;
        return await ${sockVar}.__origSendMessage(jid, fallback, ...rest);
      }
      throw e;
    }
  };
  console.log('✅ sendMessage wrapped with image fallback');
}
// === END IMAGE FALLBACK ===

`;

if (src.includes('IMAGE FALLBACK (auto-added)')) {
  console.log('ℹ️ image fallback already present');
} else {
  src = src.slice(0, lineStart) + resilience + src.slice(lineStart);
  fs.writeFileSync(path, src);
  try {
    execSync('node --check daniel.js', { stdio: 'pipe' });
    console.log('✅ image fallback inserted, syntax OK');
  } catch (e) {
    fs.writeFileSync(path, fs.readFileSync(path + '.pre-imgfallback'));
    console.error('❌ syntax error, rolled back');
    process.exit(1);
  }
}
