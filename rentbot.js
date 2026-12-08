// RENT BOT BY WEAVER & LORD.BROKEN 


const path = require('path')
const fs = require('fs-extra')
const chalk = require('chalk')
const pino = require('pino')

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys')
//=========================
// 🔮GLOBALS 
//=========================
const activeSockets = new Map()
    global.__COLD_ACTIVE_SOCKETS = activeSockets;
    global.__SESSION_META = global.__SESSION_META || {};;
const manuallyRemovedSessions = new Set();
const reconnectAttempts = new Map();
const OWNER_ID = '8638513243'; 
const PREMIUM_PATH = path.join(__dirname, 'premium.json');
const PAIRINGS_PATH = path.join(__dirname, 'pairings.json');
const SESSIONS_ROOT = path.join(__dirname, 'sessions');
fs.ensureDirSync(SESSIONS_ROOT)


// ============================
// HELPERS
// ============================

// Read premium users from file
function getPremiumUsers() {
    if (!fs.existsSync(PREMIUM_PATH)) return [];
    const raw = fs.readJsonSync(PREMIUM_PATH);
    const now = Date.now();
    if (Array.isArray(raw)) return raw.map(String);
    if (typeof raw !== 'object' || raw === null) return [];
    const ids = [];
    for (const [id, rec] of Object.entries(raw)) {
        if (rec === true) { ids.push(String(id)); continue; }
        if (rec && typeof rec === 'object') {
            if (rec.expiresAt && now > rec.expiresAt) continue;
            ids.push(String(id));
        }
    }
    return ids;
}

// Check if telegramId can generate a pair (owner or premium)
// ⚡ NOTE: no longer enforced — kept for future use
function canGeneratePair(telegramId) {
    const premiumUsers = getPremiumUsers();

    // If premiumUsers is an array, use it directly
    if (Array.isArray(premiumUsers)) {
        return telegramId === OWNER_ID || premiumUsers.some(x => String(x) === String(telegramId));
    }

    // If premiumUsers is an object (keys are user IDs)
    if (typeof premiumUsers === 'object' && premiumUsers !== null) {
        return telegramId === OWNER_ID || Object.keys(premiumUsers).some(k => String(k) === String(telegramId));
    }

    // Fallback: treat as no premium users
    return telegramId === OWNER_ID;
}

// Cleanup expired pending pairing codes
function cleanupExpiredPairings() {
    if (!fs.existsSync(PAIRINGS_PATH)) return;

    const pairings = fs.readJsonSync(PAIRINGS_PATH);
    const now = Date.now();
    const EXPIRY = 5 * 60 * 1000; // 5 min expiration

    for (const [code, info] of Object.entries(pairings)) {
        if (info.status === 'pending' && now - info.createdAt > EXPIRY) {
            delete pairings[code];
        }
    }

    fs.writeJsonSync(PAIRINGS_PATH, pairings, { spaces: 2 });
}

// Check if a phone number is paired
function isPaired(phoneNumber) {
    if (!fs.existsSync(PAIRINGS_PATH)) return false;

    const pairings = fs.readJsonSync(PAIRINGS_PATH);
    return Object.values(pairings).some(p => p.phoneNumber === phoneNumber && p.status === 'paired');
}

function escapeMarkdown(text) {
    return text.replace(/[_*[\]()~`>#+=|{}.!-]/g, '\\$&');
}

function isOwner(id) { 
    return id.toString() === OWNER_ID.toString()
}

/* ============================
 GENERATE AND START PAIRING
=============================*/

function premiumRecordForUser(telegramId) {
    try {
        const raw = JSON.parse(require("fs").readFileSync(PREMIUM_PATH, "utf8"));
        const id = String(telegramId);

        if (Array.isArray(raw)) {
            return raw.map(String).includes(id)
                ? { plan: "permanent", expiresAt: null }
                : null;
        }

        const rec = raw && raw[id];
        if (rec === true) return { plan: "permanent", expiresAt: null };
        return rec && typeof rec === "object" ? rec : null;
    } catch (e) {
        return null;
    }
}

function premiumExpiryTime(rec) {
    if (!rec || rec.expiresAt == null) return null;
    const n = Number(rec.expiresAt);
    if (Number.isFinite(n)) return n;
    const parsed = Date.parse(rec.expiresAt);
    return Number.isFinite(parsed) ? parsed : null;
}

function premiumExpiredForUser(telegramId) {
    if (String(telegramId) === String(OWNER_ID)) return false;
    const rec = premiumRecordForUser(telegramId);
    const expiry = premiumExpiryTime(rec);
    return expiry !== null && expiry <= Date.now();
}

function premiumActiveForUser(telegramId) {
    if (String(telegramId) === String(OWNER_ID)) return true;
    const rec = premiumRecordForUser(telegramId);
    if (!rec) return false;
    const expiry = premiumExpiryTime(rec);
    return expiry === null || expiry > Date.now();
}

async function startSession(telegramId, phoneNumber, isPremium) {
    const sessionKey = `${telegramId}-${phoneNumber}`;
    manuallyRemovedSessions.delete(sessionKey);

    // ⚡ FREE MODE — pairing is open to everyone
    // (authorization check removed — anyone can pair)

    console.log(chalk.cyan(`📥 Pair request → user: ${telegramId} | number: ${phoneNumber}`))

    const sessionPath = path.join(SESSIONS_ROOT, telegramId, phoneNumber);
    
    if (premiumExpiredForUser(telegramId)) {
        await fs.remove(sessionPath).catch(() => {});
        console.log("[PREMIUM] Expired session blocked:", telegramId, phoneNumber);
        return { sock: null, code: null, expired: true };
    }

await fs.ensureDir(sessionPath);

    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    const { version } = await fetchLatestBaileysVersion();

    const _px = require("./daniel");
    const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: "silent" }),
        agent: (typeof _px.getProxyAgent === "function" ? _px.getProxyAgent() : null) || undefined,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        browser: (() => {
            try {
                const UA = require("user-agents");
                const ua = new UA({ deviceCategory: "desktop" });
                const parts = ua.userAgent.match(/(Windows NT [\d.]+|Macintosh; Intel Mac OS X [\d_.]+|X11; Linux x86_64)/);
                const os = parts ? parts[1] : "Macintosh; Intel Mac OS X 10_15_7";
                const br = ua.userAgent.includes("Firefox") ? "Firefox" : ua.userAgent.includes("Edg") ? "Edge" : "Chrome";
                const v = ua.userAgent.match(/(Chrome|Firefox|Edg)\/([\d.]+)/);
                return [os, br, v ? v[2] : "120.0.0"];
            } catch (e) {
                const _os = ["Mac OS", "Windows", "Ubuntu"];
                const _br = ["Chrome", "Firefox", "Safari"];
                const _vr = ["119.0.0", "120.0.0", "121.0.0"];
                return [_os[Math.floor(Math.random()*3)], _br[Math.floor(Math.random()*3)], _vr[Math.floor(Math.random()*3)]];
            }
        })(),
        generateHighQualityLinkPreview: false,
        defaultQueryTimeoutMs: 60000
    });

    // ===== ANTI-BAN SEND WRAPPER =====
    if (typeof sock.sendMessage === "function") {
        const _origSend = sock.sendMessage.bind(sock);
        sock.sendMessage = async function(jid, content, opts) {
            try {
                const _txt = (content && (content.text || content.caption)) || "";
                if (_txt && _txt.length > 8) {
                    if (!sock.__recentSends) sock.__recentSends = new Map();
                    const _k = jid + "|" + _txt.slice(0, 40);
                    const _last = sock.__recentSends.get(_k) || 0;
                    if (Date.now() - _last < 300000) return { key: { id: "deduped" } };
                    sock.__recentSends.set(_k, Date.now());
                }
                if (_txt.length > 20 && Math.random() < 0.3) {
                    try { await sock.sendPresenceUpdate("composing", jid); await new Promise(r => setTimeout(r, 500 + Math.random() * 1500)); await sock.sendPresenceUpdate("paused", jid); } catch (e) {}
                }
                const w = _px.rateWait ? _px.rateWait() : 0;
                const h = _px.humanDelay ? _px.humanDelay(500, 2000) : 0;
                const total = w + h;
                if (total > 0) await new Promise(r => setTimeout(r, total));
            } catch (e) {}
            return _origSend(jid, content, opts);
        };
    }

    sock.ev.on("creds.update", saveCreds);

    const Asura = require("./daniel");
    await Asura(sock, { isPremium });

    sock.ev.on("connection.update", async ({ connection, lastDisconnect }) => {

        if (connection === "open") {
            console.log("✅ CONNECTED:", phoneNumber);
            try {
                const _pxcfg = require("fs-extra").readJsonSync(require("path").join(process.cwd(), "proxies.json")).catch ? {} : {};
            } catch (e) {}
            try {
                if (!global.__SESSION_META) global.__SESSION_META = {};
                const _pxc = (() => { try { return require("fs-extra").readJsonSync(require("path").join(process.cwd(), "proxies.json")) || {}; } catch { return {}; } })();
                const _plist = (_pxc.list || []);
                const _pick = _plist.length ? _plist[Math.floor(Math.random()*_plist.length)] : null;
                global.__SESSION_META[sessionKey] = {
                    proxy: _pick ? (_pick.label || _pick.url.replace(/:[^:@]+@/, ':****@')) : 'direct',
                    browser: sock && sock.authState ? 'fp-set' : 'default',
                    health: null
                };
            } catch (e) {}
            activeSockets.set(sessionKey, sock);
            logActiveSessions();
        }

        if (connection === "close") {
            try {
                const _pxm = require("./daniel");
                const code = lastDisconnect?.error?.output?.statusCode;
                if ([401,403,428,503,500,502,504].includes(code) && typeof _pxm.rotateProxy === "function") {
                    _pxm.rotateProxy();
                    console.log("[PROXY] rotated due to disconnect code", code);
                }
            } catch (e) {}
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            console.log("❌ CLOSED:", statusCode);

            activeSockets.delete(sessionKey);

            if (manuallyRemovedSessions.has(sessionKey)) {
                manuallyRemovedSessions.delete(sessionKey);
                await fs.remove(sessionPath).catch(() => {});
                console.log("🗑️ Session removed:", phoneNumber);
                return;
            }

            if (statusCode === DisconnectReason.loggedOut) {
                await fs.remove(sessionPath).catch(() => {});
                console.log("Logged out permanently. Saved session removed.");
                return;
            }

            console.log("🔄 Reconnecting...");
            setTimeout(() => {
                if (!manuallyRemovedSessions.has(sessionKey)) {
                    if (premiumExpiredForUser(telegramId)) {
                        disconnectSession(telegramId, phoneNumber)
                            .catch(err => console.log("Expired session cleanup:", err.message));
                        return;
                    }
                    startSession(telegramId, phoneNumber, premiumActiveForUser(telegramId))
                        .catch(err => console.log("Reconnect error:", err.message));
                }
            }, 5000);
        }
    });

    // Request pairing only if not already registered
    let code = null;

    if (!state.creds.registered) {
        await new Promise(r => setTimeout(r, 2000));
        code = await sock.requestPairingCode(phoneNumber);
        console.log("🕊️ Pair Code:", code);
    }

    return { sock, code };
}

// Check whether a saved WhatsApp session is registered
function isSessionRegistered(sessionPath) {
    try {
        const credsPath = path.join(sessionPath, "creds.json");
        if (!fs.existsSync(credsPath)) return false;

        const creds = fs.readJsonSync(credsPath);
        return creds.registered === true && !!creds.me;
    } catch {
        return false;
    }
}

// ============================
// 📋 HELPERS
// ============================

function logActiveSessions() {
    console.log(chalk.magenta(`✴️ Active Sessions: ${activeSockets.size}\n`))
}

function listUserSessions(telegramId) {
    const userPath = path.join(SESSIONS_ROOT, telegramId)
    if (!fs.existsSync(userPath)) return []

    return fs
        .readdirSync(userPath)
        .filter(folder => fs.statSync(path.join(userPath, folder)).isDirectory())
}

// ============================
// ❌ DISCONNECT SESSION
// ============================

async function disconnectSession(telegramId, phoneNumber) {
    const sessionKey = `${telegramId}-${phoneNumber}`;
    const sessionPath = path.join(SESSIONS_ROOT, String(telegramId), String(phoneNumber));
    const sock = activeSockets.get(sessionKey);

    manuallyRemovedSessions.add(sessionKey);
    activeSockets.delete(sessionKey);

    if (sock) {
        try {
            await sock.logout();
        } catch (err) {
            console.log("Logout notice:", err.message);
        }
    }

    await fs.remove(sessionPath);

    console.log(chalk.red(`⭕ ${phoneNumber} session removed`));
    logActiveSessions();
}

async function restoreSessions() {
    if (!fs.existsSync(SESSIONS_ROOT)) return;

    const users = fs.readdirSync(SESSIONS_ROOT);

    for (const telegramId of users) {
        const userPath = path.join(SESSIONS_ROOT, telegramId);

        if (!fs.statSync(userPath).isDirectory()) continue;

        const phoneNumbers = fs.readdirSync(userPath);

        for (const phoneNumber of phoneNumbers) {
            console.log("♻️ Restoring session:", telegramId, phoneNumber);

            try {
                if (premiumExpiredForUser(telegramId)) {
                    await disconnectSession(telegramId, phoneNumber);
                    continue;
                }
                await startSession(telegramId, phoneNumber, premiumActiveForUser(telegramId));
            } catch (err) {
                console.log("Restore error:", err.message);
            }
        }
    }
}

// ============================
// 📦 EXPORTS
// ============================

module.exports = {
    activeSockets,
    isSessionRegistered,
    startSession,
    restoreSessions,
    listUserSessions,
    disconnectSession,
    getPremiumUsers,
    canGeneratePair,
    cleanupExpiredPairings,
    escapeMarkdown,
    isOwner
}