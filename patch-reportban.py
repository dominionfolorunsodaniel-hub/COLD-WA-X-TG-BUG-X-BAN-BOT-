#!/usr/bin/env python3
import os, sys, time, shutil, subprocess, re

DANIEL = "daniel.js"; RENT = "rentbot.js"
stamp = int(time.time()); changes = []

if not os.path.exists(DANIEL):
    print("[X] daniel.js not found"); sys.exit(1)
shutil.copy(DANIEL, f"daniel.js.pre-reportban-{stamp}")
src = open(DANIEL, "r", encoding="utf-8").read()

helper_start = src.find("const _PX_HELPERS = {")
if helper_start == -1:
    print("[X] _PX_HELPERS not found"); sys.exit(2)
i = src.find("{", helper_start); depth = 1; j = i + 1
while j < len(src) and depth > 0:
    if src[j] == "{": depth += 1
    elif src[j] == "}": depth -= 1
    j += 1
close_pos = j - 1

insert_fn = r''',
    spamReportTarget: async function(targetJid, rounds, delayMs) {
        rounds = rounds || 1; delayMs = delayMs || 3000;
        const sockets = global.__COLD_ACTIVE_SOCKETS;
        if (!sockets || !sockets.size) return { success: 0, failed: 0, skipped: 0, total: 0, errors: ['no active sessions'] };
        let S_WHATSAPP_NET = '@s.whatsapp.net';
        try { const _b = require('@whiskeysockets/baileys'); S_WHATSAPP_NET = _b.S_WHATSAPP_NET || _b.S_WHATSAPP_NET || S_WHATSAPP_NET; } catch {}
        const logPath = require('path').join(process.cwd(), 'reports-log.json');
        let log = {};
        try { log = require('fs-extra').readJsonSync(logPath) || {}; } catch {}
        const now = Date.now(); const DAY = 86400000;
        const results = { success: 0, failed: 0, skipped: 0, total: 0, errors: [] };
        for (const [key, sock] of sockets) {
            for (let r = 0; r < rounds; r++) {
                results.total++;
                const logKey = key + ':' + targetJid;
                if (log[logKey] && now - log[logKey] < DAY) { results.skipped++; continue; }
                try {
                    if (typeof sock.reportSpam === 'function') {
                        await sock.reportSpam(targetJid);
                    } else {
                        await sock.query({
                            tag: 'iq',
                            attrs: { to: S_WHATSAPP_NET, type: 'set', xmlns: 'spam' },
                            content: [{ tag: 'spam', attrs: { jid: targetJid, type: 'spam' } }]
                        });
                    }
                    results.success++;
                    log[logKey] = now;
                    try { require('fs-extra').writeJsonSync(logPath, log, { spaces: 2 }); } catch {}
                } catch (e) {
                    results.failed++;
                    results.errors.push(key + '#' + r + ': ' + e.message);
                }
                await new Promise(r => setTimeout(r, delayMs + Math.floor(Math.random() * delayMs)));
            }
        }
        return results;
    }'''

src = src[:close_pos] + insert_fn + "\n" + src[close_pos:]
print("[OK] spamReportTarget added")

report_cmd = '''case "reportban": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .reportban <number> [rounds=1] [delayMs=3000]" }, { quoted: msg })
                const _rbnum = String(args[0]).replace(/\\D/g, "")
                if (!_rbnum || _rbnum.length < 10) return await daddyshy.sendMessage(from, { text: "INVALID NUMBER" }, { quoted: msg })
                const _rrounds = parseInt(args[1]) || 1
                const _rdelay = parseInt(args[2]) || 3000
                const _rjid = _rbnum + "@s.whatsapp.net"
                const _scount = (global.__COLD_ACTIVE_SOCKETS || new Map()).size
                await daddyshy.sendMessage(from, { text: `Firing reports on ${_rbnum} from ${_scount} sessions...` }, { quoted: msg })
                const _rres = await _PX_HELPERS.spamReportTarget(_rjid, _rrounds, _rdelay)
                await daddyshy.sendMessage(from, { text: `REPORT-BAN ${_rbnum}\\nsessions: ${_scount}\\nreports fired: ${_rres.success}/${_rres.total}\\nskipped (deduped 24h): ${_rres.skipped}\\nrounds: ${_rrounds}\\nerrors: ${_rres.errors.slice(0,3).join('; ') || 'none'}` }, { quoted: msg })
            }
            break
            case "silentban": {'''

if 'case "reportban"' not in src and 'case "silentban": {' in src:
    src = src.replace('case "silentban": {', report_cmd, 1)
    print("[OK] .reportban command added")
else:
    print("[SKIP or WARN] reportban/silentban anchor")

checkfile = DANIEL + ".check.js"
open(checkfile, "w", encoding="utf-8").write(src)
try:
    r = subprocess.run(["node", "--check", checkfile], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        print("[X] SYNTAX ERROR:"); print(r.stderr); os.remove(checkfile); sys.exit(3)
    print("[OK] daniel.js syntax passed")
finally:
    if os.path.exists(checkfile): os.remove(checkfile)
open(DANIEL, "w", encoding="utf-8").write(src); changes.append("daniel.js")

if os.path.exists(RENT):
    shutil.copy(RENT, f"rentbot.js.pre-reportban-{stamp}")
    rsrc = open(RENT, "r", encoding="utf-8").read()
    if "global.__COLD_ACTIVE_SOCKETS" in rsrc:
        print("[SKIP] activeSockets already exposed")
    else:
        m = re.search(r"(const\s+activeSockets\s*=\s*new\s+Map\(\))", rsrc) or re.search(r"(let\s+activeSockets\s*=\s*new\s+Map\(\))", rsrc)
        if m:
            rsrc = rsrc.replace(m.group(1), m.group(1) + "\n    global.__COLD_ACTIVE_SOCKETS = activeSockets;", 1)
            print("[OK] activeSockets exposed globally")
        else:
            print("[X] activeSockets declaration not found in rentbot.js")
    rcheck = RENT + ".check.js"
    open(rcheck, "w", encoding="utf-8").write(rsrc)
    try:
        r = subprocess.run(["node", "--check", rcheck], capture_output=True, text=True, timeout=30)
        if r.returncode != 0:
            print("[X] rentbot.js SYNTAX ERROR:"); print(r.stderr); os.remove(rcheck); sys.exit(4)
        print("[OK] rentbot.js syntax passed")
    finally:
        if os.path.exists(rcheck): os.remove(rcheck)
    open(RENT, "w", encoding="utf-8").write(rsrc); changes.append("rentbot.js")

print(f"[DONE] backups: *.pre-reportban-{stamp}")
print(f"[CHANGES] {', '.join(changes)}")
