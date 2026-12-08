'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-defense-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
const changes = [];

// requires
if (!src.includes("require('./defense-core')")) {
  const eol = src.indexOf('\n');
  const reqs = [
    "const defense = require('./defense-core')",
    "const resilience = require('./resilience')",
    "const diagnostics = require('./diagnostics')",
    ""
  ].join('\n');
  src = src.slice(0, eol + 1) + reqs + src.slice(eol + 1);
  changes.push('3 requires added');
}

// inbound defense hook + resilience on connect
if (!src.includes('__defenseHooked')) {
  const evAnchor = 'daddyshy.ev.on(';
  const evIdx = src.indexOf(evAnchor);
  if (evIdx !== -1) {
    const hook = [
      '/* __defenseHooked */',
      'daddyshy.ev.on("messages.upsert", async (upd) => {',
      '    if (upd.type !== "notify") return;',
      '    if (daddyshy.user?.id && !defense.__selfSet) { defense.setSelf(daddyshy.user.id); defense.__selfSet = true; }',
      '    for (const m of upd.messages) {',
      '        try {',
      '            const r = await defense.inspect(daddyshy, m);',
      '            if (r.dropped) console.log("[DEFENSE] dropped " + r.tag);',
      '        } catch (e) {}',
      '    }',
      '});',
      'daddyshy.ev.on("connection.update", (u) => {',
      '    try {',
      '        if (u.connection === "open") resilience.onConnect();',
      '        if (u.connection === "close") {',
      '            const ms = resilience.onDisconnect(u.lastDisconnect?.error?.message || "closed");',
      '            console.log("[RESILIENCE] closed — backoff " + Math.round(ms/1000) + "s");',
      '        }',
      '    } catch (e) {}',
      '});',
      ''
    ].join('\n');
    src = src.slice(0, evIdx) + hook + src.slice(evIdx);
    changes.push('defense + resilience listeners attached');
  }
}

// new command cases
if (!src.includes('case "diagnostics"')) {
  const insertBefore = '            case "bugs":\n            case "bugmenu": {';
  const newCases = [
    '            case "diagnostics": {',
    '                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });',
    '                const _diag = diagnostics.collect({',
    '                    daddyshy, defense, resilience,',
    '                    hardening: (typeof hardeningMod !== "undefined") ? hardeningMod : null,',
    '                    bugMenuScale: (typeof bugMenuScale !== "undefined") ? bugMenuScale : null',
    '                });',
    '                return await daddyshy.sendMessage(from, { text: "```" + _diag + "```" }, { quoted: msg });',
    '            }',
    '            case "antibug": {',
    '                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });',
    '                const _abSub = (args[0] || "").toLowerCase();',
    '                const _abNum = (args[1] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\\D/g, "");',
    '                if (_abSub === "on") { const c = defense.loadAntiBug(); c.enabled = true; defense.saveAntiBug(c); return await daddyshy.sendMessage(from, { text: "✅ antibug ON" }, { quoted: msg }); }',
    '                if (_abSub === "off") { const c = defense.loadAntiBug(); c.enabled = false; defense.saveAntiBug(c); return await daddyshy.sendMessage(from, { text: "❌ antibug OFF" }, { quoted: msg }); }',
    '                if (_abSub === "add") {',
    '                    if (!_abNum) return await daddyshy.sendMessage(from, { text: "❌ .antibug add <number|reply>" }, { quoted: msg });',
    '                    defense.addProtection(_abNum);',
    '                    return await daddyshy.sendMessage(from, { text: "✅ protected " + _abNum }, { quoted: msg });',
    '                }',
    '                if (_abSub === "remove" || _abSub === "rm") {',
    '                    if (!_abNum) return await daddyshy.sendMessage(from, { text: "❌ .antibug remove <number>" }, { quoted: msg });',
    '                    const ok = defense.removeProtection(_abNum);',
    '                    return await daddyshy.sendMessage(from, { text: ok ? "✅ removed " + _abNum : "⚠️ not found" }, { quoted: msg });',
    '                }',
    '                if (_abSub === "list") {',
    '                    const nums = defense.listProtection();',
    '                    const cfg = defense.loadAntiBug();',
    '                    const txt = "antibug: " + (cfg.enabled ? "ON" : "OFF") + "\\nprotected: " + nums.length + "\\n\\n" + (nums.length ? nums.join("\\n") : "none");',
    '                    return await daddyshy.sendMessage(from, { text: "```" + txt + "```" }, { quoted: msg });',
    '                }',
    '                return await daddyshy.sendMessage(from, { text: "Usage:\\n.antibug on|off\\n.antibug add <number|reply>\\n.antibug remove <number>\\n.antibug list" }, { quoted: msg });',
    '            }',
    ''
  ].join('\n');
  if (src.includes(insertBefore)) {
    src = src.replace(insertBefore, newCases + insertBefore);
    changes.push('.diagnostics + .antibug commands added');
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
