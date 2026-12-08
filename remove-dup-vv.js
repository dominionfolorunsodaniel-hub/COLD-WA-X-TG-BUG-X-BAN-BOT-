const fs = require('fs');
const { execSync } = require('child_process');
const path = './daniel.js';
let src = fs.readFileSync(path, 'utf8');
fs.writeFileSync(path + '.pre-dupclean', src);
console.log('✅ backup: daniel.js.pre-dupclean');

// Remove the old fix-vv-cache listener block (VIEW-ONCE CACHE LISTENER - old style)
const oldStart = '// === VIEW-ONCE CACHE LISTENER (auto-added, standalone) ===';
const oldEnd = '// === END VIEW-ONCE CACHE LISTENER ===';
const s = src.indexOf(oldStart);
const e = src.indexOf(oldEnd);
if (s === -1) { console.log('ℹ️ old listener not found — already clean'); }
else {
  src = src.slice(0, s) + src.slice(e + oldEnd.length);
  fs.writeFileSync(path, src);
  try { execSync('node --check daniel.js', { stdio: 'pipe' }); console.log('✅ old listener removed, syntax OK'); }
  catch (err) { fs.writeFileSync(path, fs.readFileSync(path + '.pre-dupclean')); console.error('❌ rolled back'); process.exit(1); }
}

// Also remove the old inline cache block inside the main handler (from add-vv-feature.js)
const inlineStart = '// === VIEW-ONCE CACHE (auto-added) ===';
const inlineEnd = '// === END VIEW-ONCE CACHE ===';
const s2 = src.indexOf(inlineStart);
const e2 = src.indexOf(inlineEnd);
if (s2 === -1) { console.log('ℹ️ inline cache block not found — already clean'); }
else {
  src = src.slice(0, s2) + src.slice(e2 + inlineEnd.length);
  fs.writeFileSync(path, src);
  try { execSync('node --check daniel.js', { stdio: 'pipe' }); console.log('✅ inline cache block removed, syntax OK'); }
  catch (err) { fs.writeFileSync(path, fs.readFileSync(path + '.pre-dupclean')); console.error('❌ rolled back'); process.exit(1); }
}
