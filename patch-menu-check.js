'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-mc-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);

// idempotent check
if (src.includes("id: \".check\"") && src.includes("title: \"Number Health\"")) {
  console.log('  ℹ already patched');
  process.exit(0);
}

const marker = 'id: ".mainmenu"';
const idx = src.indexOf(marker);
if (idx === -1) {
  console.error('  ✗ marker id: ".mainmenu" not found');
  process.exit(1);
}

const closeIdx = src.indexOf('}]', idx);
if (closeIdx === -1) {
  console.error('  ✗ closing }] not found after marker');
  process.exit(1);
}

const newRow = ', {\n' +
  '                            header: "Check",\n' +
  '                            title: "Number Health",\n' +
  '                            description: "Check number health score",\n' +
  '                            id: ".check"\n' +
  '                        }';

src = src.slice(0, closeIdx + 1) + newRow + src.slice(closeIdx + 1);
fs.writeFileSync(TARGET, src);

try {
  execSync('node --check daniel.js', { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK');
  console.log('  ✓ backup: ' + require('path').basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
