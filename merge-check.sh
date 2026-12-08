#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")"

echo "[1/3] replacing .check with full health card"
cat > patch-check.js << 'PJS_EOF'
'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-check-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);

// 1) replace .check case body
const checkStart = 'case "check": {';
const checkIdx = src.indexOf(checkStart);
if (checkIdx === -1) { console.error('ERR: .check not found'); process.exit(1); }

// find the closing: this case ends at "break" after its block
const afterCheck = checkIdx + checkStart.length;
const checkEnd = src.indexOf('\n            break\n', afterCheck);
if (checkEnd === -1) { console.error('ERR: .check closing break not found'); process.exit(1); }

const newCheck = [
'case "check": {',
'                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })',
'                const _ckRaw = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\\D/g, "")',
'                if (!_ckRaw || _ckRaw.length < 10) return await daddyshy.sendMessage(from, { text: "USAGE: .check <number|reply>" }, { quoted: msg })',
'                await daddyshy.sendMessage(from, { text: "🔍 checking " + _ckRaw + " ..." }, { quoted: msg })',
'                const _ckH = await _PX_HELPERS.checkNumberHealth(daddyshy, _ckRaw).catch(e => ({ error: e.message }))',
'                if (_ckH.error) return await daddyshy.sendMessage(from, { text: "ERROR: " + _ckH.error }, { quoted: msg })',
'                const _ckBar = (function (s) {',
'                    const filled = Math.round(s / 10)',
'                    return "█".repeat(filled) + "░".repeat(10 - filled)',
'                })(_ckH.score || 0)',
'                const _ckVerdict = _ckH.label === "HEALTHY" ? "✅ HEALTHY"',
'                    : _ckH.label === "WEAK" ? "⚠️ WEAK"',
'                    : _ckH.label === "FRAGILE" ? "🔶 FRAGILE"',
'                    : _ckH.label === "BANNED / NOT REGISTERED" ? "❌ BANNED / NOT REGISTERED"',
'                    : _ckH.label === "LIKELY BANNED" ? "❌ LIKELY BANNED"',
'                    : "❔ UNKNOWN"',
'                const _ckPic = _ckH.profilePic ? "yes" : "no"',
'                const _ckStat = _ckH.status || "none"',
'                const _ckTxt = [',
'                    "📊 CHECK: " + _ckRaw,',
'                    "━━━━━━━━━━━━━━━━━━━━",',
'                    "status:     " + _ckVerdict,',
'                    "score:      " + _ckBar + " " + _ckH.score + "/100",',
'                    "",',
'                    "exists:     " + _ckH.exists,',
'                    "registered: " + _ckH.registered,',
'                    "profilePic: " + _ckPic,',
'                    "status:     " + _ckStat',
'                ].join("\\n")',
'                return await daddyshy.sendMessage(from, { text: _ckTxt }, { quoted: msg })',
'            }'
].join('\n');

src = src.slice(0, checkIdx) + newCheck + src.slice(checkEnd + '\n            break\n'.length - '\n            break'.length);
// careful: preserve the "break" that follows
// simpler: re-add the break after newCheck
src = src.slice(0, checkIdx) + newCheck + '\n            break' + src.slice(checkEnd + '\n            break'.length);

// 2) turn .checknum into alias
const checknumStart = 'case "checknum": {';
const cnIdx = src.indexOf(checknumStart);
if (cnIdx !== -1) {
  const afterCn = cnIdx + checknumStart.length;
  const cnEnd = src.indexOf('\n            }\n            break', afterCn);
  if (cnEnd !== -1) {
    const aliasBlock = [
'case "checknum": {',
'                // alias — same handler as .check',
'                const _cnRaw = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\\D/g, "")',
'                if (!_cnRaw || _cnRaw.length < 10) return await daddyshy.sendMessage(from, { text: "USAGE: .checknum <number|reply>" }, { quoted: msg })',
'                const _cnH = await _PX_HELPERS.checkNumberHealth(daddyshy, _cnRaw).catch(e => ({ error: e.message }))',
'                if (_cnH.error) return await daddyshy.sendMessage(from, { text: "ERROR: " + _cnH.error }, { quoted: msg })',
'                const _cnBar = (function (s) { const f = Math.round(s/10); return "█".repeat(f) + "░".repeat(10-f) })(_cnH.score || 0)',
'                const _cnTxt = [',
'                    "📊 CHECK: " + _cnRaw,',
'                    "━━━━━━━━━━━━━━━━━━━━",',
'                    "status:     " + _cnH.label,',
'                    "score:      " + _cnBar + " " + _cnH.score + "/100",',
'                    "exists:     " + _cnH.exists,',
'                    "registered: " + _cnH.registered',
'                ].join("\\n")',
'                return await daddyshy.sendMessage(from, { text: _cnTxt }, { quoted: msg })',
'            }',
'            break'
    ].join('\n');
    src = src.slice(0, cnIdx) + aliasBlock + src.slice(cnEnd + '\n            }\n            break'.length);
  }
}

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
PJS_EOF
node patch-check.js

echo "[2/3] cleaning menu nav (remove .checknum row, keep .check)"
cat > patch-nav2.js << 'PJN_EOF'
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
PJN_EOF
node patch-nav2.js

echo "[3/3] verifying"
node --check daniel.js && echo "  ✓ daniel.js valid"
node --check bugmenu-scale.js && echo "  ✓ bugmenu-scale.js valid"
echo ""
echo "DONE."
echo "  .check <number>   -> full health card"
echo "  .checknum <num>   -> same (alias, kept for muscle memory)"
echo ""
echo "Restart: pkill -f 'node index.js'; node index.js"
