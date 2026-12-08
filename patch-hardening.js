'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-hard-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
let changes = [];

if (!src.includes("require('./bot-hardening')")) {
  const eol = src.indexOf('\n');
  src = src.slice(0, eol + 1) + "const hardening = require('./bot-hardening')\n" + src.slice(eol + 1);
  changes.push('require bot-hardening');
}

const insertBefore = '            case "bugs":\n            case "bugmenu": {';
const newCases = [
'            case "ratecheck": {',
'                const _rc = hardening.rateStatus();',
'                const _rcTxt = [',
'                    "sends/min: " + _rc.sendsPerMin,',
'                    "soft limit: " + _rc.soft,',
'                    "hard limit: " + _rc.hard,',
'                    "level: " + _rc.level',
'                ].join("\\n");',
'                return await daddyshy.sendMessage(from, { text: "```" + _rcTxt + "```" }, { quoted: msg });',
'            }',
'            case "proxyhealth": {',
'                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });',
'                await daddyshy.sendMessage(from, { text: "Testing proxies..." }, { quoted: msg });',
'                const _ph = await hardening.proxyHealth();',
'                const _phTxt = ["ALIVE " + _ph.alive + "/" + _ph.total]',
'                    .concat(_ph.results.map(r => (r.ok ? "OK  " : "FAIL") + " " + r.label + " " + r.ms + "ms" + (r.err ? " (" + r.err + ")" : "")))',
'                    .join("\\n");',
'                return await daddyshy.sendMessage(from, { text: "```" + _phTxt + "```" }, { quoted: msg });',
'            }',
'            case "reportban-status": {',
'                const _rs = hardening.reportbanStatus();',
'                const _rsTxt = [',
'                    _rs.truth,',
'                    "",',
'                    "logged: " + _rs.totalLogged',
'                ].concat(_rs.recent.map(r => r.target + " -> " + r.outcome + " @ " + new Date(r.ts).toISOString()))',
'                 .join("\\n");',
'                return await daddyshy.sendMessage(from, { text: "```" + _rsTxt + "```" }, { quoted: msg });',
'            }',
''].join('\n');

if (src.includes('case "ratecheck"')) {
  changes.push('cases already present');
} else if (src.includes(insertBefore)) {
  src = src.replace(insertBefore, newCases + insertBefore);
  changes.push('3 hardening cases inserted');
} else {
  console.error('ERR: marker not found');
  process.exit(1);
}

fs.writeFileSync(TARGET, src);
try {
  execSync('node --check daniel.js', { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK — ' + changes.join(', '));
  console.log('  ✓ backup: ' + require('path').basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
