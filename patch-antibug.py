#!/usr/bin/env python3
import os, sys, time, shutil, subprocess, re

DANIEL = "daniel.js"
if not os.path.exists(DANIEL):
    print("[X] daniel.js not found"); sys.exit(1)
stamp = int(time.time())
shutil.copy(DANIEL, f"daniel.js.pre-antibug-{stamp}")
src = open(DANIEL, "r", encoding="utf-8").read()
changes = []

helpers_js = r''',
    loadAntiBug: function() {
        const p = require('path').join(process.cwd(), 'antibug.json');
        try { return require('fs-extra').readJsonSync(p) || { enabled: true, numbers: [] }; }
        catch { return { enabled: true, numbers: [] }; }
    },
    saveAntiBug: function(db) {
        const p = require('path').join(process.cwd(), 'antibug.json');
        try { require('fs-extra').writeJsonSync(p, db, { spaces: 2 }); return true; } catch { return false; }
    },
    isProtected: function(num) {
        try {
            const db = this.loadAntiBug();
            if (db.enabled === false) return false;
            const key = String(num || '').replace(/\D/g, '');
            if (!key) return false;
            return (db.numbers || []).some(n => String(n).replace(/\D/g, '') === key);
        } catch { return false; }
    },
    addProtection: function(num) {
        const db = this.loadAntiBug();
        const key = String(num || '').replace(/\D/g, '');
        if (!key || key.length < 10) return false;
        if (!db.numbers) db.numbers = [];
        if (db.numbers.some(n => String(n).replace(/\D/g, '') === key)) return 'already';
        db.numbers.push(key);
        return this.saveAntiBug(db) ? 'added' : false;
    },
    removeProtection: function(num) {
        const db = this.loadAntiBug();
        const key = String(num || '').replace(/\D/g, '');
        if (!key) return false;
        const before = (db.numbers || []).length;
        db.numbers = (db.numbers || []).filter(n => String(n).replace(/\D/g, '') !== key);
        if (db.numbers.length === before) return 'not-found';
        return this.saveAntiBug(db) ? 'removed' : false;
    },
    toggleProtection: function(num, on) {
        const db = this.loadAntiBug();
        const key = String(num || '').replace(/\D/g, '');
        if (!key || key.length < 10) return false;
        if (!db.numbers) db.numbers = [];
        const exists = db.numbers.some(n => String(n).replace(/\D/g, '') === key);
        if (on && !exists) db.numbers.push(key);
        if (!on && exists) db.numbers = db.numbers.filter(n => String(n).replace(/\D/g, '') !== key);
        return this.saveAntiBug(db) ? (on ? 'protected' : 'unprotected') : false;
    },
    listProtection: function() {
        const db = this.loadAntiBug();
        return { enabled: db.enabled !== false, numbers: db.numbers || [] };
    }'''

# insert into _PX_HELPERS
m = re.search(r"const _PX_HELPERS = \{", src)
if not m:
    print("[X] _PX_HELPERS not found"); sys.exit(2)
i = src.find("{", m.start()); depth = 1; j = i + 1
while j < len(src) and depth > 0:
    if src[j] == "{": depth += 1
    elif src[j] == "}": depth -= 1
    j += 1
close_pos = j - 1
if "isProtected" not in src:
    src = src[:close_pos] + helpers_js + "\n" + src[close_pos:]
    changes.append("antibug-helpers"); print("[OK] antibug helpers")
else: print("[SKIP] antibug helpers present")

# ===== GUARDS: block reports/ban if target protected =====

# guard in startReportBanLoop
guard1_old = "const state = { target: digits, targetJid: digits + '@s.whatsapp.net', maxReports: maxReports || 10000, fired: 0, startedAt: Date.now(), intervalSec: intervalSec || 60, expiresAt: expiresAt || 0, sender: sender || null, stopped: false };"
guard1_new = """if (this.isProtected && this.isProtected(digits)) { console.log('[ANTIBUG] blocked loop on protected number ' + digits); return false; }
        const state = { target: digits, targetJid: digits + '@s.whatsapp.net', maxReports: maxReports || 10000, fired: 0, startedAt: Date.now(), intervalSec: intervalSec || 60, expiresAt: expiresAt || 0, sender: sender || null, stopped: false };"""
if guard1_old in src and "blocked loop on protected" not in src:
    src = src.replace(guard1_old, guard1_new, 1)
    changes.append("guard-loop"); print("[OK] guard in report loop")

# guard in startReportBanTurbo
guard2_old = """const state = {
            target: digits, targetJid: digits + '@s.whatsapp.net',
            maxReports: maxReports || 10000, fired: 0, startedAt: Date.now(),
            intervalSec: 30, expiresAt: expiresAt || 0, sender: sender || null,
            stopped: false, turbo: true
        };"""
guard2_new = """if (this.isProtected && this.isProtected(digits)) { console.log('[ANTIBUG] blocked turbo on protected number ' + digits); return false; }
        const state = {
            target: digits, targetJid: digits + '@s.whatsapp.net',
            maxReports: maxReports || 10000, fired: 0, startedAt: Date.now(),
            intervalSec: 30, expiresAt: expiresAt || 0, sender: sender || null,
            stopped: false, turbo: true
        };"""
if guard2_old in src and "blocked turbo on protected" not in src:
    src = src.replace(guard2_old, guard2_new, 1)
    changes.append("guard-turbo"); print("[OK] guard in turbo")

# guard in silentBanAdd
guard3_old = "function silentBanAdd(num, scope, groupJid, by, durationMs) {\n    const b = loadSilentBans(); const key = String(num).replace(/\\D/g, \"\")"
guard3_new = """function silentBanAdd(num, scope, groupJid, by, durationMs) {
    try { if (_PX_HELPERS && _PX_HELPERS.isProtected && _PX_HELPERS.isProtected(num)) { console.log('[ANTIBUG] blocked silentban on protected ' + num); return null; } } catch (e) {}
    const b = loadSilentBans(); const key = String(num).replace(/\\D/g, "")"""
if guard3_old in src and "blocked silentban on protected" not in src:
    src = src.replace(guard3_old, guard3_new, 1)
    changes.append("guard-silentban"); print("[OK] guard in silentban")

# ===== COMMANDS =====
new_cmds = '''case "antibug": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                const _abSub = (args[0] || "list").toLowerCase()
                if (_abSub === "on" || _abSub === "off") {
                    const _abDb = _PX_HELPERS.loadAntiBug();
                    _abDb.enabled = (_abSub === "on")
                    _PX_HELPERS.saveAntiBug(_abDb)
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG ${_abSub.toUpperCase()}\\nall protections ${_abSub === "on" ? "active" : "disabled (protection list ignored)"}` }, { quoted: msg })
                }
                if (_abSub === "add") {
                    if (!args[1]) return await daddyshy.sendMessage(from, { text: "USAGE: .antibug add <number>" }, { quoted: msg })
                    const _abNum = String(args[1]).replace(/\\D/g, "")
                    const _abRes = _PX_HELPERS.addProtection(_abNum)
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG add ${_abNum}: ${_abRes}` }, { quoted: msg })
                }
                if (_abSub === "remove" || _abSub === "del") {
                    if (!args[1]) return await daddyshy.sendMessage(from, { text: "USAGE: .antibug remove <number>" }, { quoted: msg })
                    const _abNum = String(args[1]).replace(/\\D/g, "")
                    const _abRes = _PX_HELPERS.removeProtection(_abNum)
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG remove ${_abNum}: ${_abRes}` }, { quoted: msg })
                }
                if (_abSub === "list") {
                    const _abList = _PX_HELPERS.listProtection()
                    const _abLines = _abList.numbers.length ? _abList.numbers.map(n => "- " + n).join("\\n") : "none"
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG STATUS: ${_abList.enabled ? "ENABLED" : "DISABLED"}\\nPROTECTED (${_abList.numbers.length}):\\n${_abLines}` }, { quoted: msg })
                }
                if (_abSub === "self") {
                    const _abNum = String(sender).replace(/\\D/g, "")
                    const _abRes = _PX_HELPERS.addProtection(_abNum)
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG self ${_abNum}: ${_abRes}` }, { quoted: msg })
                }
                return await daddyshy.sendMessage(from, { text: "USAGE: .antibug on|off|add <num>|remove <num>|list|self" }, { quoted: msg })
            }
            break
            case "session-weight": {'''

if 'case "antibug"' not in src and 'case "session-weight": {' in src:
    src = src.replace('case "session-weight": {', new_cmds, 1)
    changes.append("cmd-antibug"); print("[OK] antibug command")
else: print("[SKIP] antibug command present")

# ===== MENU ROWS =====
menu_anchor = 'makeRow("Sessions", "ꜱᴇꜱꜱɪᴏɴꜱ", "All paired sessions", ".session-list")'
menu_new = menu_anchor + ''',
                                    makeRow("AntiBug", "ᴀɴᴛɪ ʙᴜɢ", "Protection list", ".antibug list"),
                                    makeRow("ABOn", "ᴀɴᴛɪ ʙᴜɢ ᴏɴ", "Enable protection", ".antibug on"),
                                    makeRow("ABSelf", "ᴀɴᴛɪ ʙᴜɢ ꜱᴇʟꜰ", "Protect yourself", ".antibug self"),
                                    makeRow("CheckNum", "ᴄʜᴇᴄᴋ ɴᴜᴍʙᴇʀ", "Number health", ".checknum"),
                                    makeRow("SessionW", "ꜱᴇꜱꜱɪᴏɴ ᴡᴇɪɢʜᴛ", "Session firing weight", ".session-weight")'''
if menu_anchor in src and 'makeRow("AntiBug"' not in src:
    src = src.replace(menu_anchor, menu_new, 1)
    changes.append("menu-antibug"); print("[OK] menu rows")
else: print("[SKIP] menu rows present")

# ===== syntax check =====
checkfile = DANIEL + ".check.js"
open(checkfile, "w", encoding="utf-8").write(src)
try:
    r = subprocess.run(["node", "--check", checkfile], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        print("[X] SYNTAX:"); print(r.stderr); os.remove(checkfile); sys.exit(3)
    print("[OK] syntax")
finally:
    if os.path.exists(checkfile): os.remove(checkfile)
open(DANIEL, "w", encoding="utf-8").write(src)
print(f"[DONE] backups *.pre-antibug-{stamp}")
print(f"[CHANGES] {', '.join(changes) or 'none'}")
