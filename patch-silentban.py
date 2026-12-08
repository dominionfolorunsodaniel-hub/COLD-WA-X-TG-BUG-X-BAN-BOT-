#!/usr/bin/env python3
import os, sys, time, shutil, subprocess

DANIEL = "daniel.js"
if not os.path.exists(DANIEL):
    print("[X] daniel.js not found"); sys.exit(1)

stamp = int(time.time())
backup = f"daniel.js.pre-silentban-{stamp}"
shutil.copy(DANIEL, backup)
src = open(DANIEL, "r", encoding="utf-8").read()
orig = src
changes = []

# 1) module-scope helpers
helper_anchor = "fs.ensureDirSync(SESSIONS_ROOT)"
helpers_block = helper_anchor + r'''

// ============================================================
// SILENT BAN MODULE (injected)
// ============================================================
const SILENT_BAN_PATH = require("path").join(process.cwd(), "silent-bans.json")
function loadSilentBans() { try { return require("fs-extra").readJsonSync(SILENT_BAN_PATH) || {} } catch { return {} } }
function saveSilentBans(b) { try { require("fs-extra").writeJsonSync(SILENT_BAN_PATH, b, { spaces: 2 }) } catch (e) { console.error("silentban save:", e.message) } }
function silentBanAdd(num, scope, groupJid, by) {
    const b = loadSilentBans(); const key = String(num).replace(/\D/g, "")
    if (!b[key]) b[key] = { num: key, scopes: {}, bannedAt: Date.now(), by: by || null }
    if (scope === "global") b[key].scopes.global = true
    else if (scope === "group" && groupJid) b[key].scopes[groupJid] = true
    else if (scope === "dm") b[key].scopes.dm = true
    else if (scope === "group") b[key].scopes.group_global = true
    saveSilentBans(b); return b[key]
}
function silentBanRemove(num, scope, groupJid) {
    const b = loadSilentBans(); const key = String(num).replace(/\D/g, "")
    if (!b[key]) return false
    if (scope === "global") delete b[key].scopes.global
    else if (scope === "group" && groupJid) delete b[key].scopes[groupJid]
    else if (scope === "dm") delete b[key].scopes.dm
    else if (scope === "group") delete b[key].scopes.group_global
    else delete b[key]
    if (b[key] && !Object.keys(b[key].scopes || {}).length) delete b[key]
    saveSilentBans(b); return true
}
function silentBanCheck(num, groupJid) {
    const key = String(num || "").replace(/\D/g, ""); if (!key) return false
    const sb = loadSilentBans(); const e = sb[key]
    if (e) { const s = e.scopes || {}; if (s.global || s.group_global || (groupJid && s[groupJid]) || (!groupJid && s.dm)) return true }
    try {
        const legacy = require("fs-extra").readJsonSync(require("path").join(process.cwd(), "bans.json")) || {}
        if (legacy[key] || legacy[key + "@s.whatsapp.net"]) return true
    } catch {}
    return false
}
function silentBanList() { return loadSilentBans() }
'''

if helper_anchor in src and "SILENT BAN MODULE (injected" not in src:
    src = src.replace(helper_anchor, helpers_block, 1)
    changes.append("helpers")
else:
    print("[WARN] helper anchor not found")

# 2) enforcement
enforce_anchor = "const sender = msg.key.fromMe ? botNumber : (msg.key.participant || msg.key.remoteJid)"
enforce_block = enforce_anchor + r'''
        // ===== SILENT BAN ENFORCEMENT (injected) =====
        try {
            const _sbNum = String(sender || "").split("@")[0].split(":")[0].replace(/\D/g, "")
            const _sbGroup = isGroup ? from : null
            if (_sbNum && typeof silentBanCheck === "function" && silentBanCheck(_sbNum, _sbGroup)) {
                if (isGroup) {
                    try {
                        const _meta = await daddyshy.groupMetadata(from)
                        const _me = _meta.participants.find(p => p.id === botNumber)
                        const _iAmAdmin = _me && (_me.admin === "admin" || _me.admin === "superadmin")
                        if (_iAmAdmin) {
                            try { await daddyshy.sendMessage(from, { delete: { remoteJid: from, fromMe: false, id: msg.key.id, participant: sender } }) } catch {}
                        }
                    } catch {}
                }
                return
            }
        } catch (e) {}
'''

if enforce_anchor in src and "SILENT BAN ENFORCEMENT (injected" not in src:
    src = src.replace(enforce_anchor, enforce_block, 1)
    changes.append("enforcement")
else:
    print("[WARN] enforcement anchor not found")

# 3) rejoin guard
gp_anchor = 'if (action !== "add" && action !== "remove") return;'
gp_block = gp_anchor + r'''
    // ===== BAN REJOIN GUARD (injected) =====
    if (action === "add") {
        for (const p of participants) {
            const _pn = String(p).split("@")[0].split(":")[0].replace(/\D/g, "")
            try { if (_pn && typeof silentBanCheck === "function" && silentBanCheck(_pn, id)) { await daddyshy.groupParticipantsUpdate(id, [p], "remove") } } catch {}
        }
    }
'''
if gp_anchor in src and "BAN REJOIN GUARD (injected" not in src:
    src = src.replace(gp_anchor, gp_block, 1)
    changes.append("rejoin-guard")
else:
    print("[WARN] rejoin-guard anchor not found")

# 4) commands
ban_marker = 'case "ban": {'
cmd_block = r'''case "silentban": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .silentban <number> [group|dm|global]" }, { quoted: msg })
                const _snum = String(args[0]).replace(/\D/g, "")
                if (!_snum || _snum.length < 10) return await daddyshy.sendMessage(from, { text: "INVALID NUMBER" }, { quoted: msg })
                const _scope = (args[1] || (isGroup ? "group" : "dm")).toLowerCase()
                const _gjid = isGroup ? from : null
                silentBanAdd(_snum, _scope, _gjid, sender)
                await daddyshy.sendMessage(from, { text: `silent ban: ${_snum} | scope: ${_scope}${_gjid && _scope==="group" ? " | " + _gjid.split("@")[0] : ""}` }, { quoted: msg })
            }
            break
            case "silentunban": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .silentunban <number> [group|dm|global]" }, { quoted: msg })
                const _unum = String(args[0]).replace(/\D/g, "")
                const _uscope = (args[1] || (isGroup ? "group" : "dm")).toLowerCase()
                const _ugjid = isGroup ? from : null
                const _was = silentBanRemove(_unum, _uscope, _ugjid)
                await daddyshy.sendMessage(from, { text: _was ? `unbanned ${_unum} (${_uscope})` : `not banned: ${_unum} (${_uscope})` }, { quoted: msg })
            }
            break
            case "silentlist": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                const _all = silentBanList(); const _keys = Object.keys(_all)
                if (!_keys.length) return await daddyshy.sendMessage(from, { text: "no silent bans." }, { quoted: msg })
                const _lines = _keys.map(k => `- ${k} [${Object.keys(_all[k].scopes||{}).join(",") || "none"}]`)
                await daddyshy.sendMessage(from, { text: `SILENT BANS (${_keys.length})\n\n${_lines.join("\n")}` }, { quoted: msg })
            }
            break
            '''
if ban_marker in src and 'case "silentban"' not in src:
    src = src.replace(ban_marker, cmd_block + ban_marker, 1)
    changes.append("commands")
else:
    if 'case "silentban"' in src: print("[SKIP] commands already present")
    else: print("[WARN] ban command anchor not found")

if src == orig:
    print("[X] no changes — anchors not matched, daniel.js untouched"); sys.exit(2)

tmp = DANIEL + ".tmp"
open(tmp, "w", encoding="utf-8").write(src)
try:
    r = subprocess.run(["node", "--check", tmp], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        print("[X] SYNTAX ERROR — reverting")
        print(r.stderr)
        os.remove(tmp); sys.exit(3)
    print("[OK] syntax check passed")
except FileNotFoundError:
    print("[WARN] node not in PATH")
except Exception as e:
    print("[WARN] syntax check failed:", e)

os.replace(tmp, DANIEL)
print(f"[DONE] patched. backup: {backup}")
print(f"[CHANGES] {', '.join(changes)}")
