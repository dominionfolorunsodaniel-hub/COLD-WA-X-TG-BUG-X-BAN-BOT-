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

    // pair-in-progress guard — refuse duplicate pair attempts within 90s
    if (!global.__pairInflight) global.__pairInflight = new Map();
    const _lastPair = global.__pairInflight.get(sessionKey) || 0;
    if (Date.now() - _lastPair < 90000) {
        console.log("[PAIR-GUARD] refuse duplicate — last pair " + Math.round((Date.now()-_lastPair)/1000) + "s ago");
        return { sock: null, code: null, duplicate: true, waitMs: 90000 - (Date.now() - _lastPair) };
    }
    global.__pairInflight.set(sessionKey, Date.now());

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

    // ===== AUTO-HEAL CORRUPT CREDS =====
    try {
        const _cp = path.join(sessionPath, "creds.json");
        if (fs.existsSync(_cp)) {
            const _c = fs.readJsonSync(_cp);
            const _ok = (_c.noiseKey && String(_c.noiseKey).length > 20)
                     && (_c.signedIdentityKey && String(_c.signedIdentityKey).length > 20);
            if (!_ok && !_c.registered) {
                console.log("[CREDS] corrupt — wiping " + _cp);
                fs.removeSync(sessionPath);
                fs.ensureDirSync(sessionPath);
            }
        }
    } catch (e) { console.log("[CREDS] validate err:", e.message); }
    // ===== END AUTO-HEAL =====
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    const { version } = await fetchLatestBaileysVersion();

    const _px = require("./daniel");
    
// Fetch the latest WhatsApp Web version to avoid 405 client_too_old errors.
const { fetchLatestWaWebVersion } = require("@whiskeysockets/baileys");
let liveVersion;
try {
    liveVersion = await fetchLatestWaWebVersion();
    console.log("[VERSION] Using live WA Web version:", liveVersion.version);
} catch (e) {
    console.log("[VERSION] Could not fetch live version, using bundled:", e.message);
    liveVersion = { version: [2, 3000, 1028442591] }; // fallback
}

const sock = makeWASocket({
        autoConnect: false,
        version: liveVersion.version,
        // version: [2, 3000, 1028442591], // REMOVED: hardcoded version may be stale
        connectTimeoutMs: 90000,
        defaultQueryTimeoutMs: 120000,
        keepAliveIntervalMs: 30000,
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: "silent" }),
        agent: (typeof _px.getProxyAgent === "function" ? _px.getProxyAgent() : null) || undefined,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        browser: ["Ubuntu", "Chrome", "22.04.4"],
        generateHighQualityLinkPreview: false,
        defaultQueryTimeoutMs: 60000
    });





// Start the socket — required because autoConnect: false

// ── STRICT ONCE-PER-SOCKET PAIRING GATE ──
let _pairCodeOnce = false;
sock.ev.on("connection.update", async (update) => {
    if (sock.authState.creds.registered) return;
    if (_pairCodeOnce) return;
    if (!update.qr) return;
    _pairCodeOnce = true;
    try {
        const cleanNumber = phoneNumber.replace(/\D/g, "");
        const code = await sock.requestPairingCode(cleanNumber);
        console.log("🕊️ Pair Code (STRICT ONCE):", code);
    } catch (e) {
        // Do NOT reset _pairCodeOnce. Resetting is what caused multiple codes.
        console.log("[PAIRING] ❌ Request failed (no retry on same socket):", e.message);
    }
});

sock.connect();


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


sock.ev.on("connection.update", async (update) => {
    if (update.connection === "connecting" && !sock.authState.creds.registered) {
        console.log("[PAIRING] Connection is connecting. Waiting 5s before requesting code...");
        await new Promise(r => setTimeout(r, 5000));
        try {
            const cleanNumber = phoneNumber.replace(/\D/g, "");
            const code = await sock.requestPairingCode(cleanNumber);
            console.log("🕊️ Pair Code:", code);
        } catch (e) {
            console.log("[PAIRING] ❌ Failed to request code:", e.message);
        }
    }
});
  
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
                if (state.creds.registered && [401,403,428,503,500,502,504].includes(code) && typeof _pxm.rotateProxy === "function") {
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

            if (statusCode === 515 || statusCode === DisconnectReason.restartRequired) {
        console.log("[PAIRING] 515 restart required — reconnecting with new credentials...");
        // Your existing reconnect logic should already handle this if it reconnects on non-401 codes.
        // If not, add your reconnect call here.
    }
    if (statusCode === DisconnectReason.loggedOut) {
                await fs.remove(sessionPath).catch(() => {});
                console.log("Logged out permanently. Saved session removed.");
                return;
            }

            if (!state.creds.registered) {
                console.log("[PAIRING] ❌ Connection closed BEFORE registration."); console.log("[PAIRING] This kills the handshake. Check proxy + status code above.");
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

    // SAFE PAIRING CONNECTION CHECK
    let code = null;

    if (!state.creds.registered) {
        const ws = sock.ws;

        if (!ws) {
            throw new Error("WhatsApp WebSocket unavailable.");
        }

        await new Promise((resolve, reject) => {
            if (ws.readyState === 1) return resolve();

            let settled = false;
            let timer;

            const cleanup = () => {
                clearTimeout(timer);
                ws.removeListener("open", onOpen);
                ws.removeListener("close", onClose);
                ws.removeListener("error", onError);
            };

            const finish = (err) => {
                if (settled) return;
                settled = true;
                cleanup();
                err ? reject(err) : resolve();
            };

            const onOpen = () => finish();
            const onClose = () => finish(
                new Error("WhatsApp connection closed before pairing.")
            );
            const onError = (err) => finish(err);

            timer = setTimeout(() => finish(
                new Error("WhatsApp connection timed out.")
            ), 90000);

            ws.once("open", onOpen);
            ws.once("close", onClose);
            ws.once("error", onError);

            if (ws.readyState === 1) finish();
        });

        try {
            // Wait for server "pair-device" readiness before requesting code.
            // This is the real fix for "incorrect code" — premature request = dead code.
            await new Promise(r => setTimeout(r, 2500));
            code = await sock.requestPairingCode(phoneNumber);
            console.log("🕊️ Pair Code:", code);
        } catch (err) {
            console.error("[PAIRING ERROR] first try:", err.message);
            try {
                await new Promise(r => setTimeout(r, 1500));
                code = await sock.requestPairingCode(phoneNumber);
                console.log("🕊️ Pair Code (retry):", code);
            } catch (err2) {
                console.error("[PAIRING ERROR] retry failed:", err2.message);
                throw new Error("Pairing failed after retry: " + err2.message);
            }
        }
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

            // guard: never auto-pair on boot — only restore already-registered sessions
            const _sessPath = path.join(userPath, phoneNumber);
            if (!isSessionRegistered(_sessPath)) {
                console.log("[RESTORE] skip unregistered:", telegramId, phoneNumber);
                continue;
            }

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