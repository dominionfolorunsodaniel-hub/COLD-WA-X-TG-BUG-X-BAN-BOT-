'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-guard-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
const changes = [];

// 1) require group-guard + bot-hardening
if (!src.includes("require('./group-guard')")) {
  const eol = src.indexOf('\n');
  src = src.slice(0, eol + 1)
    + "const groupGuard = require('./group-guard')\n"
    + "const hardeningMod = require('./bot-hardening')\n"
    + src.slice(eol + 1);
  changes.push('require group-guard + bot-hardening');
}

// 2) wrap .reportban with pre-flight + honest logging
const rbPatterns = [
  '            case "reportban": {',
  '            case "reportban":',
  "            case 'reportban': {",
  "            case 'reportban':"
];
let rbFound = false;
for (const p of rbPatterns) {
  const idx = src.indexOf(p);
  if (idx !== -1) {
    if (src.includes('_rbHardeningWired')) { rbFound = true; break; }
    const insertAt = idx + p.length;
    const injection = '\n                /* _rbHardeningWired */\n'
      + '                try {\n'
      + '                    const _rbRate = hardeningMod.rateStatus();\n'
      + '                    if (_rbRate.level === "throttle") {\n'
      + '                        return await daddyshy.sendMessage(from, { text: "⚠️ Bot at throttle limit (" + _rbRate.sendsPerMin + "/min). Reportban aborted to protect account." }, { quoted: msg });\n'
      + '                    }\n'
      + '                    if (_rbRate.level === "warn") {\n'
      + '                        await daddyshy.sendMessage(from, { text: "⚠️ Caution: " + _rbRate.sendsPerMin + "/min. Report signals do NOT terminate accounts — they can flag the REPORTER." }, { quoted: msg });\n'
      + '                    }\n'
      + '                    hardeningMod.noteReportban(String((args[0]||"").replace(/\\D/g,"")), "invoked");\n'
      + '                } catch (e) {}\n';
    src = src.slice(0, insertAt) + injection + src.slice(insertAt);
    rbFound = true;
    changes.push('.reportban wrapped with pre-flight + logging');
    break;
  }
}
if (!rbFound) changes.push('.reportban NOT found — skipped');

// 3) hook messages.upsert listener for group guards
if (!src.includes('__groupGuardHookInstalled')) {
  const evAnchor = 'daddyshy.ev.on(';
  const evIdx = src.indexOf(evAnchor);
  if (evIdx !== -1) {
    const hook = [
      '/* __groupGuardHookInstalled */',
      'daddyshy.ev.on("messages.upsert", async (upd) => {',
      '    if (upd.type !== "notify") return;',
      '    for (const m of upd.messages) {',
      '        if (!m.key || !m.key.remoteJid || !m.key.remoteJid.endsWith("@g.us")) continue;',
      '        if (m.key.fromMe) continue;',
      '        try { await groupGuard.enforce(daddyshy, m, {}); } catch (e) {}',
      '    }',
      '});',
      ''
    ].join('\n');
    src = src.slice(0, evIdx) + hook + src.slice(evIdx);
    changes.push('group-guard listener attached');
  } else {
    changes.push('ev.on anchor NOT found — guard hook skipped');
  }
}

// 4) add .guardstatus command
if (!src.includes('case "guardstatus"')) {
  const insertBefore = '            case "bugs":\n            case "bugmenu": {';
  const newCase = [
    '            case "guardstatus": {',
    '                const _gs = groupGuard.stats();',
    '                const _gsLines = ["Groups configured: " + _gs.groupsConfigured, ""]',
    '                    .concat(Object.entries(_gs.toggles).map(([jid, keys]) => jid.split("@")[0] + ": " + (keys.length ? keys.join(",") : "none")));',
    '                return await daddyshy.sendMessage(from, { text: "```" + _gsLines.join("\\n") + "```" }, { quoted: msg });',
    '            }',
    ''
  ].join('\n');
  if (src.includes(insertBefore)) {
    src = src.replace(insertBefore, newCase + insertBefore);
    changes.push('.guardstatus added');
  } else {
    changes.push('bug menu anchor NOT found — .guardstatus skipped');
  }
}

fs.writeFileSync(TARGET, src);
try {
  execSync('node --check daniel.js', { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK');
  changes.forEach(c => console.log('    - ' + c));
  console.log('  ✓ backup: ' + require('path').basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
