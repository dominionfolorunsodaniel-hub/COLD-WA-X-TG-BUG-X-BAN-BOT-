'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'bugmenu-scale.js';
const BACKUP = TARGET + '.bak-blob-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);

const oldBlock = [
  "  const teks = (typeof _tabTexts === 'function')",
  "    ? _tabTexts(tab, stats)",
  "    : (_tabTexts[tab] || '');"
].join('\n');

const newBlock = [
  "  let teks = (typeof _tabTexts === 'function')",
  "    ? _tabTexts(tab, stats)",
  "    : (_tabTexts[tab] || '');",
  "  if (tab !== 'home' && typeof TABS_TEXT !== 'undefined' && TABS_TEXT[tab]) {",
  "    teks = TABS_TEXT[tab];",
  "  } else if (!teks || teks.length < 10) {",
  "    teks = (typeof TABS_TEXT !== 'undefined' && TABS_TEXT[tab]) || '';",
  "  }"
].join('\n');

if (src.includes("if (tab !== 'home' && typeof TABS_TEXT")) {
  console.log('  ℹ already patched, skipping');
} else if (src.includes(oldBlock)) {
  src = src.replace(oldBlock, newBlock);
  fs.writeFileSync(TARGET, src);
  console.log('  ✓ _buildBlob patched');
} else {
  console.error('  ✗ marker not found in _buildBlob');
  process.exit(1);
}

try {
  execSync('node --check ' + TARGET, { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK');
  console.log('  ✓ backup: ' + require('path').basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
