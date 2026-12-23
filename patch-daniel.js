const fs = require('fs');
let s = fs.readFileSync('daniel.js','utf8');
const before = (s.match(/require\('\.\/multivector'\)\.fireMulti/g)||[]).length;
if (before === 0) {
  console.log('no fireMulti call sites found — skipping');
  process.exit(0);
}
s = s.replace(/require\('\.\/multivector'\)\.fireMulti/g, "require('./safe-fire').fireMulti");
fs.writeFileSync('daniel.js', s);
console.log(`patched ${before} fireMulti call sites → safe-fire`);
