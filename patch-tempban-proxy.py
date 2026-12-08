#!/usr/bin/env python3
import os, sys, time, shutil, subprocess

DANIEL = "daniel.js"
if not os.path.exists(DANIEL):
    print("[X] daniel.js not found"); sys.exit(1)

stamp = int(time.time())
backup = f"daniel.js.pre-tempban-{stamp}"
shutil.copy(DANIEL, backup)
src = open(DANIEL, "r", encoding="utf-8").read()
orig = src
changes = []

# ===== find helper anchor inside daniel.js =====
helper_anchor = None
for cand in [
    "require(\"path\")", "require('path')",
    "require(\"fs\")", "require('fs')",
    "require(\"fs-extra\")", "require('fs-extra')",
]:
    if cand in src:
        helper_anchor = cand
        print(f"[OK] helper anchor found: {cand}")
        break
if not helper_anchor:
    print("[X] no helper anchor in daniel.js — aborting, paste head of file:"); print(src[:500]); sys.exit(2)

helpers_block = helper_anchor + r'''

// ============================================================
// TEMP-BAN + PROXY + ANTI-BAN MODULE (injected)
// ============================================================
const _SB_PATH = require("path").join(process.cwd(), "silent-bans.json")
const _PX_PATH = require("path").join(process.cwd(), "proxies.json")
function loadSilentBans() { try { return require("fs-extra").readJsonSync(_SB_PATH) || {} } catch { return {} } }
function saveSilentBans(b) { try { require("fs-extra").writeJsonSync(_SB_PATH, b, { spaces: 2 }) } catch (e) { console.error("silentban save:", e.message) } }
function parseDuration(str) {
    if (!str) return 24 * 3600 * 1000
    const m = String(str).match(/^(\d+)(s|m|h|d|w)$/i)
    if (!m) return null
    const n = parseInt(m[1], 10)
    const mult = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 }[m[2].toLowerCase()]
    return n * mult
}
function silentBanAdd(num, scope, groupJid, by, durationMs) {
    const b = loadSilentBans(); const key = String(num).replace(/\D/g, "")
    if (!b[key]) b[key] = { num: key, scopes: {}, bannedAt: Date.now(), by: by || null }
    if (scope === "global") b[key].scopes.global = Date.now()
    else if (scope === "group" && groupJid) b[key].scopes[groupJid] = Date.now()
    else if (scope === "dm") b[key].scopes.dm = Date.now()
    else if (scope === "group") b[key].scopes.group_global = Date.now()
    b[key].expiresAt = Date.now() + (durationMs || 86400000)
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
function silentBanPurgeExpired() {
    const b = loadSilentBans(); const now = Date.now(); let purged = 0
    for (const k of Object.keys(b)) { if (b[k].expiresAt && b[k].expiresAt <= now) { delete b[k]; purged++ } }
    if (purged) saveSilentBans(b)
    return purged
}
function silentBanCheck(num, groupJid) {
    const key = String(num || "").replace(/\D/g, ""); if (!key) return false
    const sb = loadSilentBans(); const e = sb[key]
    if (e) {
        if (e.expiresAt && e.expiresAt <= Date.now()) return false
        const s = e.scopes || {}
        if (s.global || s.group_global || (groupJid && s[groupJid]) || (!groupJid && s.dm)) return true
    }
    try {
        const legacy = require("fs-extra").readJsonSync(require("path").join(process.cwd(), "bans.json")) || {}
        if (legacy[key] || legacy[key + "@s.whatsapp.net"]) return true
    } catch {}
    return false
}
function silentBanList() { silentBanPurgeExpired(); return loadSilentBans() }

// ----- PROXY -----
let __proxyList = [], __proxyIdx = 0, __currentProxy = null
function loadProxies() {
    try {
        const cfg = require("fs-extra").readJsonSync(_PX_PATH)
        if (!cfg || cfg.enabled === false) return []
        return (cfg.list || []).filter(p => p && p.url).map(p => p.url)
    } catch { return [] }
}
function getProxyAgent() {
    if (!__proxyList.length) __proxyList = loadProxies()
    if (!__proxyList.length) return null
    if (__currentProxy) return __currentProxy
    const url = __proxyList[__proxyIdx % __proxyList.length]
    __proxyIdx++
    try {
        let Agent
        if (url.startsWith("socks")) { Agent = require("socks-proxy-agent").SocksProxyAgent }
        else { Agent = require("https-proxy-agent").HttpsProxyAgent }
        __currentProxy = new Agent(url)
        console.log("[PROXY] using:", url.replace(/:[^:@]+@/, ":****@"))
        return __currentProxy
    } catch (e) { console.error("[PROXY] agent fail:", e.message); return null }
}
function rotateProxy() { __currentProxy = null; return getProxyAgent() }

// ----- ANTI-BAN RATE LIMITER -----
const __sendLog = []
const __RATE_MAX = 20, __RATE_WINDOW = 60000
function rateWait() {
    const now = Date.now()
    while (__sendLog.length && now - __sendLog[0] > __RATE_WINDOW) __sendLog.shift()
    if (__sendLog.length < __RATE_MAX) { __sendLog.push(now); return 0 }
    const wait = __RATE_WINDOW - (now - __sendLog[0])
    return Math.max(wait, 100)
}
function humanDelay(min, max) { min = min || 500; max = max || 2000; return Math.floor(Math.random() * (max - min) + min) }
module.exports = { getProxyAgent, rotateProxy, rateWait, humanDelay, silentBanCheck, silentBanAdd, silentBanRemove, silentBanList, silentBanPurgeExpired, parseDuration }
'''

if "TEMP-BAN + PROXY + ANTI-BAN MODULE (injected" not in src:
    src = src.replace(helper_anchor, helpers_block, 1)
    changes.append("helpers")
else:
    print("[SKIP] helpers already present")

# ===== 2) enforcement =====
enforce_anchor = "const sender = msg.key.fromMe ? botNumber : (msg.key.participant || msg.key.remoteJid)"
enforce_block = enforce_anchor + r'''
        // ===== SILENT BAN ENFORCEMENT (temp-aware, injected) =====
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

if enforce_anchor in src and "SILENT BAN ENFORCEMENT (temp-aware, injected" not in src:
    src = src.replace(enforce_anchor, enforce_block, 1)
    changes.append("enforcement")
else:
    print("[WARN] enforcement anchor not found — pasting nearby lines to debug")
    idx = src.find("const sender =")
    if idx > 0: print(repr(src[idx:idx+120]))

# ===== 3) rejoin guard =====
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
    print("[WARN] rejoin anchor not found")

# ===== 4) commands =====
ban_marker = 'case "ban": {'
cmd_block = r'''case "silentban": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .silentban <number> [duration like 30m/2h/3d] [group|dm|global]" }, { quoted: msg })
                const _snum = String(args[0]).replace(/\D/g, "")
                if (!_snum || _snum.length < 10) return await daddyshy.sendMessage(from, { text: "INVALID NUMBER" }, { quoted: msg })
                let _dur = args[1] || "24h"
                const _durMs = parseDuration(_dur)
                if (_durMs === null) return await daddyshy.sendMessage(from, { text: `INVALID DURATION: ${_dur} (use 30m / 2h / 3d / 1w)` }, { quoted: msg })
                const _scope = (args[2] || (isGroup ? "group" : "dm")).toLowerCase()
                const _gjid = isGroup ? from : null
                const _rec = silentBanAdd(_snum, _scope, _gjid, sender, _durMs)
                const _exp = new Date(_rec.expiresAt).toISOString().replace("T", " ").slice(0, 19)
                await daddyshy.sendMessage(from, { text: `SILENT TEMP-BAN\nnumber: ${_snum}\nscope: ${_scope}${_gjid && _scope==="group" ? " | " + _gjid.split("@")[0] : ""}\nuntil: ${_exp} UTC` }, { quoted: msg })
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
                if (!_keys.length) return await daddyshy.sendMessage(from, { text: "no active silent bans." }, { quoted: msg })
                const _lines = _keys.map(k => { const e = _all[k]; const rem = Math.max(0, Math.floor((e.expiresAt - Date.now())/1000)); return `- ${k} [${Object.keys(e.scopes||{}).join(",")}] ${rem}s left` })
                await daddyshy.sendMessage(from, { text: `SILENT BANS (${_keys.length})\n\n${_lines.join("\n")}` }, { quoted: msg })
            }
            break
            '''
if ban_marker in src and 'case "silentban"' not in src:
    src = src.replace(ban_marker, cmd_block + ban_marker, 1)
    changes.append("commands")
else:
    if 'case "silentban"' in src: print("[SKIP] commands already present")
    else: print("[WARN] command anchor not found")

if src == orig:
    print("[X] no changes — nothing patched"); sys.exit(2)

# syntax check with .js extension
checkfile = DANIEL + ".check.js"
open(checkfile, "w", encoding="utf-8").write(src)
ok = False
try:
    r = subprocess.run(["node", "--check", checkfile], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        print("[X] SYNTAX ERROR — reverting"); print(r.stderr); os.remove(checkfile); sys.exit(3)
    print("[OK] syntax check passed"); ok = True
except FileNotFoundError:
    print("[WARN] node not in PATH — skipping syntax check"); ok = True
finally:
    if os.path.exists(checkfile): os.remove(checkfile)

if ok:
    open(DANIEL, "w", encoding="utf-8").write(src)
    print(f"[DONE] patched. backup: {backup}")
    print(f"[CHANGES] {', '.join(changes)}")
