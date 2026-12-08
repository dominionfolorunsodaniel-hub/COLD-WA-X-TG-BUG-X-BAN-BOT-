'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const TARGET = path.join(__dirname, 'daniel.js');
const BACKUP = TARGET + '.bak-bugmenu-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
let changes = [];

// 1) require at top
if (!src.includes("require('./bugmenu-scale')")) {
  const eol = src.indexOf('\n');
  src = src.slice(0, eol + 1) + "const bugMenuScale = require('./bugmenu-scale')\n" + src.slice(eol + 1);
  changes.push('require added');
}

// 2) replace the case body
const startMark = '            case "bugs":\n            case "bugmenu": {';
const endMark = '            }\n            break\n';
const sIdx = src.indexOf(startMark);
if (sIdx === -1) { console.error('ERR: case start marker not found'); process.exit(1); }
// find the break after this case
const afterStart = sIdx + startMark.length;
const eIdx = src.indexOf('            }\n            break', afterStart);
if (eIdx === -1) { console.error('ERR: case end marker not found'); process.exit(1); }
const caseEnd = eIdx + '            }\n            break'.length;

const replacement = [
  '            case "bugs":',
  '            case "bugmenu": {',
  '                if (!isUserOwner && !isUserSudo) {',
  '                    return await daddyshy.sendMessage(from, { text: "🔒 *ʙᴜɢ ᴍᴇɴᴜ ɪꜱ ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ*" }, { quoted: msg })',
  '                }',
  '                const tab = (args[0] || "home").toLowerCase();',
  '                if (!global.__bugMenuWired) {',
  '                    global.__bugMenuWired = true;',
  '                    global.__bugMenuImg = (typeof IMG !== "undefined") ? IMG : "";',
  '                    bugMenuScale.setRenderer(function (t, s) {',
  '                        const HOME = "╭──( ᑕOᗪEᗪ ᗷᑌG ᐯ2 )──╮\\n║友 ☇ ᴏᴡɴᴇʀ : ᴅᴀᴅᴅʏ ᴄᴏʟᴅ\\n│友 ☇ ᴜꜱᴇʀ : " + pushName + "\\n║友 ☇ ᴘʀᴇꜰɪx : [ " + prefix + " ]\\n│友 ☇ ᴠᴇʀꜱɪᴏɴ : ᴠ2.0.0\\n╰━━━━━━━━━━━━━━⬣\\n\\n╭─( ʙᴀɴ ꜱᴛᴀᴛꜱ )─╮\\n│ ᴛᴏᴛᴀʟ : " + s.total + "\\n│ ᴀᴄᴛɪᴠᴇ : " + s.active + "\\n│ ᴇxᴘɪʀᴇᴅ : " + s.expired + "\\n╰━━━━━━━━━━━━━━⬣\\n\\nᴛᴀᴘ ᴀ ᴛᴀʙ ʙᴇʟᴏᴡ ☟";',
  '                        const TABS = global.__bugMenuTabs || {};',
  '                        return TABS[t] || HOME;',
  '                    }, (typeof IMG !== "undefined") ? IMG : "", "ᑕOᗪEᗪ ᗷᑌG");',
  '                }',
  '                try {',
  '                    const r = await bugMenuScale.send(daddyshy, from, msg, String(sender), tab, msg);',
  '                    if (r && r.throttled) return;',
  '                } catch (e) {',
  '                    await daddyshy.sendMessage(from, { text: "ERR menu: " + e.message }, { quoted: msg });',
  '                }',
  '                break',
  '            }',
  '            break'
].join('\n');

src = src.slice(0, sIdx) + replacement + src.slice(caseEnd);
changes.push('case body replaced');

// 3) hoist TAB_TEXTS into global.__bugMenuTabs before the switch
if (!src.includes('global.__bugMenuTabs =')) {
  const tabStart = src.indexOf('                const TABS = {');
  if (tabStart !== -1) {
    // find matching close of TABS object — first "\n                }" after start
    const tabEnd = src.indexOf('\n                }', tabStart);
    if (tabEnd !== -1) {
      const tabsBlock = src.slice(tabStart, tabEnd + '\n                }'.length);
      const hoisted = tabsBlock
        .replace('                const TABS = {', '                global.__bugMenuTabs = {')
        ;
      // insert hoisted block right before "const teks = TABS[tab] || HOME"
      // but wait — we already removed that line. Insert before the old "const HOME = `"
      const homeMarker = '                const HOME = `';
      const hIdx = src.indexOf(homeMarker);
      if (hIdx !== -1) {
        src = src.slice(0, hIdx) + hoisted + '\n\n' + src.slice(hIdx);
        changes.push('TABS hoisted to global.__bugMenuTabs');
      }
    }
  }
}

// 4) prebuild hook
if (!src.includes('bugMenuScale.prebuild')) {
  const anchor = src.indexOf('daddyshy.ev.on(');
  if (anchor !== -1) {
    const hook = 'setTimeout(function () {\n' +
      '    bugMenuScale.prebuild(daddyshy, (typeof IMG !== "undefined") ? IMG : "")\n' +
      '        .then(function (n) { console.log("[BUGMENU] prebuilt", n, "tabs") })\n' +
      '        .catch(function (e) { console.log("[BUGMENU] prebuild err:", e.message) });\n' +
      '}, 5000);\n\n';
    src = src.slice(0, anchor) + hook + src.slice(anchor);
    changes.push('prebuild hook scheduled');
  }
}

fs.writeFileSync(TARGET, src);
try {
  execSync('node --check daniel.js', { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK — ' + changes.length + ' changes: ' + changes.join(', '));
  console.log('  ✓ backup: ' + path.basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
