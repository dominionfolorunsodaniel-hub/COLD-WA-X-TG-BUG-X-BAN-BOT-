'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'bugmenu-scale.js';
const BACKUP = TARGET + '.bak-cn-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);

// remove .checknum row from nav if present
const cnRow = /_makeRow\('CheckNum','ᴄʜᴇᴄᴋ ɴᴜᴍʙᴇʀ','Number health score','\.checknum'\),\n?\s*/g;
const before = src.length;
src = src.replace(cnRow, '');
const removed = before - src.length;

// change existing .check row to .check + better label if present
src = src.replace(
  /_makeRow\([^)]*'\.checknum'[^)]*\)/,
  "_makeRow('Check','ᴄʜᴇᴄᴋ','Full number health check','.check')"
);

fs.writeFileSync(TARGET, src);
try {
  execSync('node --check ' + TARGET, { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK' + (removed ? ' (removed ' + removed + ' chars)' : ''));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  process.exit(1);
}
