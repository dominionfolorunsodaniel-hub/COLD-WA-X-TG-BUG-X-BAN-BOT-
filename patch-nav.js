'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'bugmenu-scale.js';
const BACKUP = TARGET + '.bak-nav-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);

const oldRow = "        _makeRow('Extra','ᴇxᴛʀᴀ','Ban / kick / utilities','.bugmenu extra'),";
const newRow = oldRow + "\n        _makeRow('Blank','ʙʟᴀɴᴋ ʙᴜɢ','Crash / freeze / perma','.bugmenu blank'),";

if (src.includes("_makeRow('Blank'")) {
  console.log('  ℹ nav already patched');
} else if (src.includes(oldRow)) {
  src = src.replace(oldRow, newRow);
  fs.writeFileSync(TARGET, src);
  console.log('  ✓ nav row added');
} else {
  console.error('  ✗ nav marker not found');
  process.exit(1);
}

// add blank tab text
if (!src.includes("  blank: `")) {
  const lastTab = '  perma: `';
  const idx = src.indexOf(lastTab);
  if (idx !== -1) {
    const blankTab = [
      "  blank: `╭⎔ \\`ʙʟᴀɴᴋ ʙᴜɢ\\`",
      "友 ☇ .blankcrash <num> [count] — WhatsApp hook (swipe dead)",
      "友 ☇ .blankfreeze <num> [count] — Whole-phone freeze",
      "友 ☇ .blankperma <num> — Persist until victim reboots",
      "友 ☇ .blankstop <id|all> — Kill running job",
      "友 ☇ .blanklist — Active jobs",
      "╰━━━━━━━━━━━━━━⬣",
      "count 1-1000 · 1000 = 2h · perma = no cap",
      "ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,",
      ""
    ].join('\n');
    src = src.slice(0, idx) + blankTab + src.slice(idx);
    fs.writeFileSync(TARGET, src);
    console.log('  ✓ blank tab text added');
  }
}

// update prebuild tab list
src = src.replace(
  /const tabs = \['home','android','ios','group','extra','perma'\]/,
  "const tabs = ['home','android','ios','group','extra','perma','blank']"
);

// update send() valid tab list
src = src.replace(
  /if \(!\['home','android','ios','group','extra','perma'\]\.includes\(tab\)\) tab = 'home'/,
  "if (!['home','android','ios','group','extra','perma','blank'].includes(tab)) tab = 'home'"
);

fs.writeFileSync(TARGET, src);
try {
  execSync('node --check ' + TARGET, { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK');
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
