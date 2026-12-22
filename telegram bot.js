// =================== FILE: telegram-bot.js ===================

require('dotenv').config()
require('./support-bot')

const config = require('./config')
const TelegramBot = require('node-telegram-bot-api')
const { restoreSessions, startSession, disconnectSession, isSessionRegistered, activeSockets } = require('./rentbot.js')

const fs = require('fs-extra')
const path = require('path')
const chalk = require('chalk')
const axios = require('axios')

// ================= BASIC SETUP =================
const gateRef = require('./gate-ref');
const newUser = require('./newuser');
const bot = new TelegramBot(process.env.TELEGRAM_TOKEN, { polling: true })
require('./tg_extra')(bot, { activeSockets, newUser, config });
const TOKEN = process.env.TELEGRAM_TOKEN

const SESSIONS_ROOT = path.join(__dirname, 'sessions')
fs.ensureDirSync(SESSIONS_ROOT)

const PREMIUM_USERS_FILE = path.join(__dirname, 'premium-users.json')

const ITEMS_PER_PAGE = 10
const MAX_SESSIONS = 5
// activeSockets is imported from rentbot.js
const userStates = {}
const editState = {}

// ================= URLs =================

const menuPhoto = "https://files.catbox.moe/dmq0kz.jpg"

// ================= PREMIUM CONFIG =================

const PREMIUM_CONTACT = 'COLDFX26'

const PREMIUM_STARS = {
    monthly: 100,
    permanent: 500,
}

const PREMIUM_BANK_PRICES = {
    pro:      { ngn: 3000,  usd: 2,  label: "PRO",       duration: "1 month" },
    elite:    { ngn: 8000,  usd: 5,  label: "ELITE",     duration: "1 month" },
    reseller: { ngn: 15000, usd: 10, label: "RESELLER",  duration: "1 month" },
    god:      { ngn: 20000, usd: 12, label: "GOD",       duration: "Lifetime" }
}

// ================= BOOT =================

const startTime = Date.now()
restoreSessions()
console.log(chalk.green("ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ɪꜱ ᴏɴʟɪɴᴇ - ꜰʀᴇᴇ ᴍᴏᴅᴇ"))

// ================= UTILS =================

function getSystemUptime() {
    const uptime = process.uptime()
    const days = Math.floor(uptime / 86400)
    const hours = Math.floor((uptime % 86400) / 3600)
    const mins = Math.floor((uptime % 3600) / 60)
    const secs = Math.floor(uptime % 60)
    return `${days}d ${hours}h ${mins}m ${secs}s`
}

function getUserSessions(userId) {
    const userIdStr = userId.toString()
    const userPath = path.join(SESSIONS_ROOT, userIdStr)
    if (!fs.existsSync(userPath)) return []
    return fs.readdirSync(userPath).filter(session => {
        const sessionPath = path.join(userPath, session)
        try {
            return fs.statSync(sessionPath).isDirectory() && isSessionRegistered(sessionPath)
        } catch {
            return false
        }
    })
}

function escapeHtml(str) {
    if (!str) return ''
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
}

// ================= PREMIUM HELPERS =================

function getPremiumUsers() {
    try {
        if (fs.existsSync(PREMIUM_USERS_FILE)) {
            return JSON.parse(fs.readFileSync(PREMIUM_USERS_FILE, 'utf8'))
        }
    } catch (e) {}
    return {}
}

function isPremiumUser(userId) {
    const premium = __readPremium();
    const rec = premium[String(userId)];
    if (!rec) return false;
    return !rec.expiresAt || Number(rec.expiresAt) > Date.now();
}

// ================= RICH MESSAGE HELPERS =================

const _ENABLE_RICH = process.env.ENABLE_RICH_MESSAGES !== 'false'
let _richFailLogged = false
async function sendRichMessage(chatId, html, replyMarkup = null) {
    if (!_ENABLE_RICH) { throw new Error('rich disabled') }
    const payload = { chat_id: chatId, rich_message: { html } }
    if (replyMarkup) payload.reply_markup = replyMarkup
    try {
        const response = await axios.post(
            `https://api.telegram.org/bot${TOKEN}/sendRichMessage`,
            payload,
            { timeout: 4000 }
        )
        return response.data.result
    } catch (e) {
        if (!_richFailLogged) { _richFailLogged = true; console.log('[rich] disabled after first fail:', e.message) }
        throw e
    }
}

function richTableHtml(title, rows) {
    let html = `<table>`
    if (title) html += `<caption>${title}</caption>`
    rows.forEach((row, idx) => {
        const tag = idx === 0 ? 'th' : 'td'
        html += `<tr>${row.map(cell => `<${tag}>${cell}</${tag}>`).join('')}</tr>`
    })
    html += `</table>`
    return html
}

function stripHtml(html) {
    return String(html)
        .replace(/<img[^>]*\/?>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|tr|li|footer|blockquote)>/gi, '\n')
        .replace(/<\/(td|th)>/gi, ' | ')
        .replace(/<[^>]+>/g, '')
        .replace(/[ \t]+/g, ' ')
        .replace(/ \| \n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 1000)
}

async function replaceWithRich(chatId, html, keyboard, fallbackPhoto = menuPhoto) {
    if (editState[chatId]) {
        try { await bot.deleteMessage(chatId, editState[chatId]) } catch {}
        delete editState[chatId]
    }
    try {
        const sent = await sendRichMessage(chatId, html, keyboard)
        editState[chatId] = sent.message_id
        return sent
    } catch (err) {
        console.log(chalk.yellow("sendRich fallback →"), err.message)
    }
    const sent = await bot.sendPhoto(chatId, fallbackPhoto, {
        caption: stripHtml(html),
        parse_mode: "HTML",
        reply_markup: keyboard
    })
    editState[chatId] = sent.message_id
    return sent
}

async function replaceWithRichText(chatId, html, keyboard) {
    if (editState[chatId]) {
        try { await bot.deleteMessage(chatId, editState[chatId]) } catch {}
        delete editState[chatId]
    }
    try {
        const sent = await sendRichMessage(chatId, html, keyboard)
        editState[chatId] = sent.message_id
        return sent
    } catch (err) {
        console.log(chalk.yellow("sendRichText fallback →"), err.message)
    }
    const sent = await bot.sendMessage(chatId, stripHtml(html), {
        parse_mode: "HTML",
        reply_markup: keyboard
    })
    editState[chatId] = sent.message_id
    return sent
}

// ================= START =================

bot.onText(/^\/start(?:\s+(\S+))?$/, async (msg, match) => {
    const chatId = msg.chat.id
    const telegramId = msg.from.id

    try {
        const _refCode = match && match[1];
        if (_refCode) {
            const _rk = 'tg:' + telegramId;
            gateRef.touchUser(_rk, msg.from.first_name || msg.from.username || 'unknown');
            const _rr = gateRef.applyReferral(_rk, String(_refCode).trim().toUpperCase());
            if (_rr && _rr.ok) bot.sendMessage(chatId, '✅ Referral bound to ' + String(_rr.inviterJid || '').replace(/^tg:/, '') + ' (' + _rr.count + ' refs)').catch(() => {});
        }
    } catch (e) { console.error('[start ref]', e.message); }

    // ═══ v13: new user notification + welcome ═══
    try {
        const _rec = newUser.checkNew(msg);
        if (_rec) {
            const _total = newUser.count();
            if (String(telegramId) !== String(config.OWNER_ID)) {
                bot.sendMessage(config.OWNER_ID,
                    "🆕 *NEW USER JOINED* ⛧\n\n" +
                    newUser.formatUser(_rec) + "\n\n" +
                    "👥 total users: *" + _total + "*",
                    { parse_mode: 'Markdown' }
                ).catch(() => {});
            }
            bot.sendMessage(chatId,
                "👋 *Welcome to DEMON CORE* ⛧\n\n" +
                "You're in. Here's what you can do:\n\n" +
                "• /menu — main menu\n" +
                "• /pair — connect a WhatsApp number\n" +
                "• /premium — plans + prices\n" +
                "• /mypremium — your premium status\n" +
                "• /refer <code> — invite friends\n" +
                "• /myrefer — your referral stats\n" +
                "• /leaderboard — top inviters\n\n" +
                "Type /menu to begin.",
                { parse_mode: 'Markdown' }
            ).catch(() => {});
        }
    } catch (e) { console.error('[newuser]', e.message); }

    if (String(telegramId) === String(config.OWNER_ID)) {
        await sendAdminMenu(chatId)
    } else {
        await sendUserMenu(chatId)
    }
})

// ================= ADMIN MENU =================

async function sendAdminMenu(chatId) {
    const infoTable = richTableHtml('', [
        ['<tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ', 'ɪɴғᴏ'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴅᴇᴠ', 'ᴅᴀᴅᴅʏ ꜱʜʏ.'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴠᴇʀsɪᴏɴ', 'v1.0.0'],
        ['<tg-emoji emoji-id="5258260149037965799">💼</tg-emoji> ʜᴏsᴛ', 'Heroku']
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ — ᴀᴅᴍɪɴ</b></h2></blockquote>`,
        `<hr/>`,
        `<blockquote>${infoTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><ul>` +
            `<li><tg-emoji emoji-id="5258514780469075716">📂</tg-emoji> ᴠɪᴇᴡ ᴀʟʟ sᴇssɪᴏɴs</li>` +
            `<li><tg-emoji emoji-id="5257965810634202885">📁</tg-emoji> sᴇssɪᴏɴ ᴍᴀɴᴀɢᴇʀ</li>` +
            `<li><tg-emoji emoji-id="5260268501515377807">📣</tg-emoji> ʙʀᴏᴀᴅᴄᴀsᴛ</li>` +
            `<li><tg-emoji emoji-id="5258391025281408576">📈</tg-emoji> sʏsᴛᴇᴍ sᴛᴀᴛs</li>` +
        `</ul></blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5188344996356448758">🏆</tg-emoji> ᴀᴅᴍɪɴ ᴘᴀɴᴇʟ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [
                { text: "📂 ʟɪsᴛ ᴘᴀɪʀ", style: "danger", callback_data: "listpair" },
                { text: "📣 ʙʀᴏᴀᴅᴄᴀsᴛ", style: "primary", callback_data: "broadcast" }
            ],
            [{ text: "📈 sʏsᴛᴇᴍ sᴛᴀᴛs", style: "success", callback_data: "admin_stats" }],
            [{ text: "⬅️ ᴜsᴇʀ ᴍᴇɴᴜ", style: "danger", callback_data: "user_menu" }]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
}

// ================= USER MENU =================

async function sendUserMenu(chatId) {
    const infoTable = richTableHtml('', [
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ', 'ɪɴғᴏ'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴅᴇᴠ', 'ᴅᴀᴅᴅʏ ꜱʜʏ'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴠᴇʀsɪᴏɴ', 'v1.0.0'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴛʏᴘᴇ', 'ᴛᴇʟᴇ x ᴡᴀ']
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ</b></h2></blockquote>`,
        `<blockquote><p><b><tg-emoji emoji-id="5258362429389152256">✋</tg-emoji> ᴜsᴇʀ ᴍᴇɴᴜ</b></p></blockquote>`,
        `<hr/>`,
        `<blockquote>${infoTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴘᴀɪʀ ʏᴏᴜʀ ᴡʜᴀᴛsᴀᴘᴘ ᴛᴏ ɢᴇᴛ sᴛᴀʀᴛᴇᴅ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [
                { text: "ᴘᴀɪʀ", style: "danger", icon_custom_emoji_id: '6129639980387015660', callback_data: "pair" },
                { text: "ᴅᴇʟᴘᴀɪʀ", style: "danger", icon_custom_emoji_id: '6120729709954208730', callback_data: "delpair" }
            ],
            [{ text: "ᴘʀᴇᴍɪᴜᴍ ᴀᴄᴄᴇss", style: "success", icon_custom_emoji_id: '5462902520215002477', callback_data: "premium_menu" }],
            [{ text: "🎧 CONTACT SUPPORT — DEMON CORE", style: "primary", url: "https://t.me/Coldbooking_bot" }],
            [
                { text: "ᴛʜᴀɴᴋs", style: "primary", icon_custom_emoji_id: '5116159438062879454', callback_data: "thanks" },
                { text: "ʀᴜɴᴛɪᴍᴇ", style: "primary", icon_custom_emoji_id: '5424609712790315536', callback_data: "runtime" },
                { text: "sᴛᴀᴛs", style: "success", icon_custom_emoji_id: '5467538555158943525', callback_data: "stats" }
            ]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
}

// ================= PREMIUM =================

async function sendPremiumMenu(chatId) {
    const starsTable = richTableHtml('<tg-emoji emoji-id="5258185631355378853">⭐️</tg-emoji> ᴘᴀʏ ᴠɪᴀ ꜱᴛᴀʀꜱ', [
        ['Plan', 'Price'],
        ['<tg-emoji emoji-id="5258105663359294787">🗓</tg-emoji> 1 Month Access', `<b>${PREMIUM_STARS.monthly} ⭐</b>`],
        ['<tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> Permanent', `<b>${PREMIUM_STARS.permanent} ⭐</b>`]
    ])

    const bankTable = richTableHtml('<tg-emoji emoji-id="5238132025323444613">🏦</tg-emoji> ᴘʀᴇᴍɪᴜᴍ ᴘʟᴀɴs — USD', [
        ['Plan', 'Price'],
        ['⚡ PRO — 1 month', `<b>$${PREMIUM_BANK_PRICES.pro.usd}</b>`],
        ['🔥 ELITE — 1 month', `<b>$${PREMIUM_BANK_PRICES.elite.usd}</b>`],
        ['💀 RESELLER — 1 month', `<b>$${PREMIUM_BANK_PRICES.reseller.usd}</b>`],
        ['⛧ GOD — lifetime', `<b>$${PREMIUM_BANK_PRICES.god.usd}</b>`]
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴘʀᴇᴍɪᴜᴍ ᴀᴄᴄᴇss</b></h2></blockquote>`,
        `<blockquote><p><b><tg-emoji emoji-id="5258362429389152256">✋</tg-emoji> ᴜɴʟᴏᴄᴋ ᴜɴʟɪᴍɪᴛᴇᴅ ᴀᴄᴄᴇss ᴛᴏ ᴅᴇᴍᴏɴ ᴄᴏʀᴇ.</b></p></blockquote>`,
        `<hr/>`,
        `<blockquote>${starsTable}</blockquote>`,
        `<hr/>`,
        `<blockquote>${bankTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ꜱᴇʟᴇᴄᴛ ᴀ ᴘᴀʏᴍᴇɴᴛ ᴍᴇᴛʜᴏᴅ ʙᴇʟᴏᴡ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "⭐ Telegram Stars — Coming Soon", style: "primary", callback_data: "premium_stars" }],
            [{ text: "🏦 ᴘᴀʏ ᴠɪᴀ ʙᴀɴᴋ", style: "success", callback_data: "premium_bank" }],
            [{ text: "⬅ ʙᴀᴄᴋ", style: "danger", callback_data: "user_menu" }]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
}

async function sendPremiumStars(chatId, telegramId) {
    const table = richTableHtml('<tg-emoji emoji-id="5258185631355378853">⭐️</tg-emoji> ꜱᴛᴀʀ ᴘᴀʏᴍᴇɴᴛ', [
        ['Plan', 'Price'],
        ['<tg-emoji emoji-id="5258105663359294787">🗓</tg-emoji> 1 Month Access', `<b>${PREMIUM_STARS.monthly} ⭐</b>`],
        ['<tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> Permanent', `<b>${PREMIUM_STARS.permanent} ⭐</b>`]
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5258185631355378853">⭐️</tg-emoji> ᴘᴀʏ ᴠɪᴀ ꜱᴛᴀʀꜱ</b></h2></blockquote>`,
        `<hr/>`,
        `<blockquote>${table}</blockquote>`,
        `<hr/>`,
        `<blockquote><ul>` +
            `<li>ᴅᴍ <a href="https://t.me/${PREMIUM_CONTACT}">@${PREMIUM_CONTACT}</a></li>` +
            `<li>ꜱᴇɴᴅ ᴛʜᴇ ᴇxᴀᴄᴛ ᴀᴍᴏᴜɴᴛ ᴏꜰ <tg-emoji emoji-id="5258185631355378853">⭐️</tg-emoji> ꜱᴛᴀʀꜱ ꜰᴏʀ ʏᴏᴜʀ ᴘʟᴀɴ</li>` +
            `<li>ᴛᴀᴋᴇ ᴀ ꜱᴄʀᴇᴇɴꜱʜᴏᴛ ᴏꜰ ᴛʜᴇ ᴘᴀʏᴍᴇɴᴛ</li>` +
            `<li>ꜱᴇɴᴅ ᴛʜᴇ ꜱᴄʀᴇᴇɴꜱʜᴏᴛ ᴛᴏ <a href="https://t.me/${PREMIUM_CONTACT}">@${PREMIUM_CONTACT}</a></li>` +
            `<li>ɪɴᴄʟᴜᴅᴇ ʏᴏᴜʀ ᴛᴇʟᴇɢʀᴀᴍ ɪᴅ: <code>${escapeHtml(telegramId)}</code></li>` +
        `</ul></blockquote>`,
        `<hr/>`,
        `<blockquote><p><tg-emoji emoji-id="5258057130228849960">✅</tg-emoji> <b>ʏᴏᴜʀ ᴀᴄᴄᴇꜱꜱ ᴡɪʟʟ ʙᴇ ᴀᴄᴛɪᴠᴀᴛᴇᴅ ᴡɪᴛʜɪɴ ᴀ ꜰᴇᴡ ᴍɪɴᴜᴛᴇꜱ.</b></p></blockquote>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ — ᴘʀᴇᴍɪᴜᴍ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "💬 ᴅᴍ ᴛᴏ ᴘᴀʏ", style: "success", url: `https://t.me/${PREMIUM_CONTACT}` }],
            [
                { text: "⬅ ᴏᴛʜᴇʀ ᴍᴇᴛʜᴏᴅꜱ", style: "primary", callback_data: "premium_menu" },
                { text: "🏠 ᴍᴀɪɴ ᴍᴇɴᴜ", style: "primary", callback_data: "user_menu" }
            ]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
}

async function sendPremiumBank(chatId, telegramId) {
    const p = PREMIUM_BANK_PRICES
    const rows = [
        ["⚡ PRO — 1 month", "$2 USD / ₦3,000"],
        ["🔥 ELITE — 1 month", "$5 USD / ₦8,000"],
        ["💀 RESELLER — 1 month", "$10 USD / ₦15,000"],
        ["⛧ GOD — lifetime", "$12 USD / ₦20,000"]
    ]
    const table = rows.map(([a, b]) => `<b>${a}</b> — ${b}`).join("\n")
    const text = `<b>💳 Premium Plans</b>\n\n${table}\n\n<blockquote>Prices are in USD. For Nigerian bank transfer, contact @COLDFX26 for the current naira amount before paying. After payment, send proof to @COLDFX26 to activate.</blockquote>`
    return bot.sendMessage(chatId, text, {
        parse_mode: "HTML",
        reply_markup: {
            inline_keyboard: [
                [{ text: "📩 DM Admin to Pay", url: "https://t.me/COLDFX26" }],
                [{ text: "⬅ Back", callback_data: "menu" }]
            ]
        }
    })
}

// ================= ADMIN STATS =================

async function sendAdminStats(chatId) {
    const os = require('os')
    const ram = (process.memoryUsage().rss / 1024 / 1024).toFixed(2)
    const cpu = os.cpus()[0].model

    let totalUsers = 0
    let totalSessions = 0
    try {
        const userFolders = fs.readdirSync(SESSIONS_ROOT)
            .filter(f => fs.statSync(path.join(SESSIONS_ROOT, f)).isDirectory())
        totalUsers = userFolders.length
        for (const user of userFolders) {
            totalSessions += fs.readdirSync(path.join(SESSIONS_ROOT, user)).length
        }
    } catch (err) {
        console.log("Stats error:", err.message)
    }

    const sysTable = richTableHtml('<tg-emoji emoji-id="5258391025281408576">📈</tg-emoji> sʏsᴛᴇᴍ sᴛᴀᴛs', [
        ['Metric', 'Value'],
        ['<tg-emoji emoji-id="5258486128742244085">👥</tg-emoji> Total ᴜsᴇʀs', String(totalUsers)],
        ['<tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> ᴛᴏᴛᴀʟ Sessions', String(totalSessions)],
        ['<tg-emoji emoji-id="5258419835922030550">🕔</tg-emoji> Uptime', `<code>${getSystemUptime()}</code>`]
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5258391025281408576">📈</tg-emoji> sʏsᴛᴇᴍ sᴛᴀᴛs</b></h2></blockquote>`,
        `<hr/>`,
        `<blockquote>${sysTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5188344996356448758">🏆</tg-emoji> ᴀᴅᴍɪɴ ᴘᴀɴᴇʟ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "⬅ ʙᴀᴄᴋ ᴛᴏ ᴀᴅᴍɪɴ", callback_data: "admin_menu" }]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
}

// ================= USER STATS =================

async function sendStats(chatId, telegramId) {
    const sessions = getUserSessions(telegramId)
    const active = sessions.filter(s => activeSockets.has(`${telegramId}-${s}`)).length

    const statsTable = richTableHtml('<tg-emoji emoji-id="5203993413346680064">📊</tg-emoji> ʏᴏᴜʀ sᴛᴀᴛs', [
        ['Stat', 'Value'],
        ['<tg-emoji emoji-id="5258334469152054985">🎶</tg-emoji> ᴀᴄᴛɪᴠᴇ sᴇssɪᴏɴs', String(active)],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴛᴏᴛᴀʟ sᴇssɪᴏɴs', String(sessions.length)],
        ['<tg-emoji emoji-id="5258419835922030550">🕔</tg-emoji> ʀᴜɴᴛɪᴍᴇ', `<code>${getSystemUptime()}</code>`],
        ['<tg-emoji emoji-id="5258057130228849960">✅</tg-emoji> sᴛᴀᴛᴜs', '<b>ᴏɴʟɪɴᴇ</b>']
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5203993413346680064">📊</tg-emoji> ʏᴏᴜʀ sᴛᴀᴛs</b></h2></blockquote>`,
        `<hr/>`,
        `<blockquote>${statsTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴋᴇᴇᴘ ʏᴏᴜʀ sᴇssɪᴏɴs ʜᴇᴀʟᴛʜʏ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "user_menu" }]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
}

// ================= RUNTIME =================

async function sendRuntime(chatId) {
    const runtimeTable = richTableHtml('<tg-emoji emoji-id="5258258882022612173">⏲</tg-emoji> sʏsᴛᴇᴍ ʀᴜɴᴛɪᴍᴇ', [
        ['ᴘʀᴏᴘᴇʀᴛʏ', 'ᴠᴀʟᴜᴇ'],
        ['<tg-emoji emoji-id="5258057130228849960">✅</tg-emoji> sᴛᴀᴛᴜs', '<b>ᴏɴʟɪɴᴇ</b>'],
        ['<tg-emoji emoji-id="5258419835922030550">🕔</tg-emoji> ᴜᴘᴛɪᴍᴇ', `<code>${getSystemUptime()}</code>`]
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5258258882022612173">⏲</tg-emoji> sʏsᴛᴇᴍ ʀᴜɴᴛɪᴍᴇ</b></h2></blockquote>`,
        `<hr/>`,
        `<blockquote>${runtimeTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ʜᴀs ʙᴇᴇɴ ᴀᴄᴛɪᴠᴇ ғᴏʀ ${getSystemUptime()}</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "user_menu" }]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
}

// ================= THANKS =================

async function sendThanks(chatId) {
    const names = [
        "ᴅᴀᴅᴅʏ ꜱʜʏ",
        "ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ᴛᴇᴀᴍ",
        "ɴᴇxᴏʀᴀ-ᴛᴇᴄʜ",
        "ʀᴇɴɪ-ᴛᴇᴄʜ"
    ]

    const rows = [['#', 'Name']]
    names.forEach((n, i) => rows.push([String(i + 1), `<b>${n}</b>`]))
    const namesTable = richTableHtml('<tg-emoji emoji-id="5188344996356448758">🏆</tg-emoji> ᴛʜᴀɴᴋs ᴛᴏ ᴀʟʟ', rows)

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5188344996356448758">🏆</tg-emoji> ᴛʜᴀɴᴋs</b></h2></blockquote>`,
        `<blockquote><p><tg-emoji emoji-id="5258501105293205250">👏</tg-emoji> ᴛʜᴀɴᴋs ᴀʟᴏᴛ</p></blockquote>`,
        `<hr/>`,
        `<blockquote>${namesTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5258179403652801593">❤️</tg-emoji> ᴍᴀᴅᴇ ᴡɪᴛʜ ʟᴏᴠᴇ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "user_menu" }]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
}

// ================= PAIR =================

async function runPair(chatId, telegramId) {
    const userIdStr = telegramId.toString()
    const userPath = path.join(SESSIONS_ROOT, userIdStr)
    let sessionCount = 0
    if (fs.existsSync(userPath)) sessionCount = fs.readdirSync(userPath).length

    if (sessionCount >= MAX_SESSIONS) {
        const limitTable = richTableHtml('<tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> sᴇssɪᴏɴ ʟɪᴍɪᴛ', [
            ['ɪᴛᴇᴍ', 'ᴠᴀʟᴜᴇ'],
            ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴍᴀx sᴇssɪᴏɴs', `<b>${MAX_SESSIONS}</b>`],
            ['<tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> ʏᴏᴜʀ sᴇssɪᴏɴs', `<b>${sessionCount}</b>`],
            ['<tg-emoji emoji-id="5258057130228849960">✅</tg-emoji> sᴛᴀᴛᴜs', '<b>ʟɪᴍɪᴛ ʀᴇᴀᴄʜᴇᴅ</b>']
        ])

        const html = [
            `<blockquote><h2><b><tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> sᴇssɪᴏɴ ʟɪᴍɪᴛ ʀᴇᴀᴄʜᴇᴅ</b></h2></blockquote>`,
            `<blockquote><p>ᴏɴʟʏ <b>${MAX_SESSIONS}</b> sᴇssɪᴏɴs ᴀʟʟᴏᴡᴇᴅ ᴘᴇʀ ᴜsᴇʀ.</p></blockquote>`,
            `<hr/>`,
            `<blockquote>${limitTable}</blockquote>`,
            `<hr/>`,
            `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴅᴇʟᴇᴛᴇ ᴀɴ ᴇxɪsᴛɪɴɢ sᴇssɪᴏɴ ʙᴇғᴏʀᴇ ᴘᴀɪʀɪɴɢ ᴀɴᴏᴛʜᴇʀ</footer></blockquote>`
        ].join('')

        const keyboard = {
            inline_keyboard: [
                [{ text: "🗑 ᴍʏ sᴇssɪᴏɴs", style: "danger", callback_data: "listpair" }],
                [{ text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "user_menu" }]
            ]
        }

        await replaceWithRichText(chatId, html, keyboard)
        return
    }

    userStates[telegramId] = { action: 'pairing', chatId: chatId }

    const pairInfoTable = richTableHtml('<tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> ᴘᴀɪʀ ɪɴғᴏ', [
        ['Item', 'Value'],
        ['<tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> Format', '<code>2348012345678</code>'],
        ['<tg-emoji emoji-id="5258509201306557640">📍</tg-emoji> Country Code', 'Required'],
        ['<tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> No + sign', 'Just digits'],
        ['<tg-emoji emoji-id="5258258882022612173">⏲</tg-emoji> Validity', '<b>60 seconds</b>']
    ])

    const html = [
        `<blockquote><h2><b><tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> ᴘᴀɪʀ ɴᴜᴍʙᴇʀ</b></h2></blockquote>`,
        `<blockquote><p>sᴇɴᴅ ʏᴏᴜʀ ᴡʜᴀᴛsᴀᴘᴘ ɴᴜᴍʙᴇʀ ᴛᴏ ɢᴇᴛ ᴀ ᴘᴀɪʀɪɴɢ ᴄᴏᴅᴇ.</p></blockquote>`,
        `<hr/>`,
        `<blockquote>${pairInfoTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><p>ᴛʏᴘᴇ <code>/cancel</code> ᴛᴏ ᴄᴀɴᴄᴇʟ</p></blockquote>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴇxᴀᴍᴘʟᴇ: <code>2348012345678</code></footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "❌ ᴄᴀɴᴄᴇʟ", style: "primary", callback_data: "cancel_pair" }]
        ]
    }

    await replaceWithRichText(chatId, html, keyboard)
}

// ================= PAIR GATE =================

async function runPairWithGate(chatId, telegramId) {
    const loadingHtml = [
        `<blockquote><h2><b><tg-emoji emoji-id="5257965174979042426">📝</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ʙᴏᴛ</b></h2></blockquote>`,
        `<hr/>`,
        `<blockquote><p><b><tg-emoji emoji-id="5258258882022612173">⏲</tg-emoji> ʟᴏᴀᴅɪɴɢ ᴅᴇᴍᴏɴ ᴄᴏʀᴇ ʙᴏᴛ...</b></p></blockquote>`,
        `<blockquote><footer><tg-emoji emoji-id="5258258882022612173">⏲</tg-emoji> ᴘʟᴇᴀꜱᴇ ᴡᴀɪᴛ</footer></blockquote>`
    ].join('')

    await replaceWithRichText(chatId, loadingHtml, null)
    await new Promise(r => setTimeout(r, 1500))

    const _restrictOn = (typeof global.__isRestrictOn === 'function') ? global.__isRestrictOn() : false;
    if (_restrictOn && !isPremiumUser(telegramId)) {
        const gateTable = richTableHtml('<tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴘʀᴇᴍɪᴜᴍ ʀᴇǫᴜɪʀᴇᴅ', [
            ['Plan', 'Price'],
            ['<tg-emoji emoji-id="5258105663359294787">🗓</tg-emoji> 1 Month Access', '<b>100 ⭐</b> / <b>₦6,000</b>'],
            ['<tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> Permanent', '<b>500 ⭐</b> / <b>₦15,000</b>']
        ])

        const gateHtml = [
            `<blockquote><h2><b><tg-emoji emoji-id="5258476306152038031">🔒</tg-emoji> ᴘʀᴇᴍɪᴜᴍ ᴀᴄᴄᴇꜱꜱ ʀᴇǫᴜɪʀᴇᴅ</b></h2></blockquote>`,
            `<blockquote><p><b><tg-emoji emoji-id="5258362429389152256">✋</tg-emoji> ᴛᴏ ᴜꜱᴇ /ᴘᴀɪʀ ʏᴏᴜ ɴᴇᴇᴅ ᴘʀᴇᴍɪᴜᴍ ᴀᴄᴄᴇꜱꜱ.</b></p></blockquote>`,
            `<hr/>`,
            `<blockquote>${gateTable}</blockquote>`,
            `<hr/>`,
            `<blockquote><p><tg-emoji emoji-id="5258509201306557640">📍</tg-emoji> <b>ᴛᴡᴏ ᴡᴀʏꜱ ᴛᴏ ɢᴇᴛ ᴀᴄᴄᴇꜱꜱ:</b></p></blockquote>`,
            `<blockquote><ul>` +
                `<li>ᴛᴀᴘ <tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> <b>ɢᴇᴛ ᴘʀᴇᴍɪᴜᴍ</b> ʙᴇʟᴏᴡ</li>` +
                `<li>ᴏʀ ᴅᴍ <a href="https://t.me/${PREMIUM_CONTACT}">@${PREMIUM_CONTACT}</a></li>` +
            `</ul></blockquote>`,
            `<hr/>`,
            `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ — ᴘʀᴇᴍɪᴜᴍ ɢᴀᴛᴇᴅ</footer></blockquote>`
        ].join('')

        const gateKeyboard = {
            inline_keyboard: [
                [{ text: "💎 ɢᴇᴛ ᴘʀᴇᴍɪᴜᴍ", style: "success", callback_data: "premium_menu" }],
                [{ text: "💬 ᴄᴏɴᴛᴀᴄᴛ ᴏᴡɴᴇʀ", style: "primary", url: `https://t.me/${PREMIUM_CONTACT}` }],
                [{ text: "⬅ ʙᴀᴄᴋ", style: "danger", callback_data: "user_menu" }]
            ]
        }

        await replaceWithRichText(chatId, gateHtml, gateKeyboard)
        return
    }

    await runPair(chatId, telegramId)
}

// ================= CANCEL PAIR =================

async function cancelPair(chatId) {
    const html = [
        `<blockquote><h2><b><tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> ᴘᴀɪʀɪɴɢ ᴄᴀɴᴄᴇʟʟᴇᴅ</b></h2></blockquote>`,
        `<blockquote><p>ʏᴏᴜ ᴄᴀɴ sᴛᴀʀᴛ ᴀ ɴᴇᴡ ᴘᴀɪʀ sᴇssɪᴏɴ ᴀɴʏ ᴛɪᴍᴇ.</p></blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [
                { text: "🎯 ʀᴇ-ᴘᴀɪʀ", style: "danger", callback_data: "pair" },
                { text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "user_menu" }
            ]
        ]
    }

    await replaceWithRichText(chatId, html, keyboard)
}

// ================= DELETE SESSION =================

async function runDelPair(chatId, telegramId) {
    const userIdStr = telegramId.toString()
    const sessions = getUserSessions(userIdStr)

    if (sessions.length === 0) {
        const html = [
            `<blockquote><h2><b><tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ɴᴏ sᴇssɪᴏɴ ғᴏᴜɴᴅ</b></h2></blockquote>`,
            `<blockquote><p>ʏᴏᴜ ᴅᴏɴ'ᴛ ʜᴀᴠᴇ ᴀɴʏ ᴀᴄᴛɪᴠᴇ sᴇssɪᴏɴs ʏᴇᴛ.</p></blockquote>`,
            `<hr/>`,
            `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴘᴀɪʀ ᴀ ɴᴇᴡ sᴇssɪᴏɴ ᴛᴏ ɢᴇᴛ sᴛᴀʀᴛᴇᴅ</footer></blockquote>`
        ].join('')

        const keyboard = {
            inline_keyboard: [
                [{ text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "user_menu" }]
            ]
        }

        await replaceWithRichText(chatId, html, keyboard)
        return
    }

    const keyboard = []
    for (const session of sessions) {
        keyboard.push([
            { text: `✘ ${session}`, callback_data: `confirm_delete_${session}` }
        ])
    }
    keyboard.push([{ text: "⬅ ʙᴀᴄᴋ", callback_data: "user_menu" }])

    const rows = [['#', 'Session']]
    sessions.forEach((s, i) => rows.push([String(i + 1), `<code>${escapeHtml(s)}</code>`]))
    const sessionTable = richTableHtml('<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ʏᴏᴜʀ sᴇssɪᴏɴs', rows)

    const html = [
        `<blockquote><h2><b><tg-emoji emoji-id="5258130763148172425">🗑</tg-emoji> sᴇʟᴇᴄᴛ ᴀ sᴇssɪᴏɴ</b></h2></blockquote>`,
        `<blockquote><p>ᴄʜᴏᴏsᴇ ᴛʜᴇ sᴇssɪᴏɴ ʏᴏᴜ ᴡᴀɴᴛ ᴛᴏ ʀᴇᴍᴏᴠᴇ.</p></blockquote>`,
        `<hr/>`,
        `<blockquote>${sessionTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5258474669769497337">❗️</tg-emoji> ᴛʜɪs ᴀᴄᴛɪᴏɴ ᴄᴀɴɴᴏᴛ ʙᴇ ᴜɴᴅᴏɴᴇ</footer></blockquote>`
    ].join('')

    await replaceWithRichText(chatId, html, { inline_keyboard: keyboard })
}

// ================= MY SESSIONS (ADMIN) =================

async function runMySessions(chatId, telegramId) {
    const userIdStr = telegramId.toString()
    const userPath = path.join(SESSIONS_ROOT, userIdStr)

    if (!fs.existsSync(userPath) || !fs.readdirSync(userPath).length) {
        const html = [
            `<blockquote><h2><b><tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> ɴᴏ sᴇssɪᴏɴ ғᴏᴜɴᴅ</b></h2></blockquote>`,
            `<blockquote><p>ᴛʜɪs ᴜsᴇʀ ʜᴀs ɴᴏ sᴇssɪᴏɴs ʏᴇᴛ.</p></blockquote>`
        ].join('')

        const keyboard = {
            inline_keyboard: [
                [{ text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "admin_menu" }]
            ]
        }

        await replaceWithRichText(chatId, html, keyboard)
        return
    }

    const numbers = fs.readdirSync(userPath)
    const page = 0
    const start = page * ITEMS_PER_PAGE
    const end = start + ITEMS_PER_PAGE
    const pageItems = numbers.slice(start, end)

    const rows = [['#', 'Session']]
    pageItems.forEach((n, i) => rows.push([String(start + i + 1), `<code>${escapeHtml(n)}</code>`]))
    const table = richTableHtml(`<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴀʟʟ ᴜsᴇʀ sᴇssɪᴏɴs — ᴘᴀɢᴇ ${page + 1}`, rows)

    const html = [
        `<blockquote><h2><b><tg-emoji emoji-id="5258514780469075716">📂</tg-emoji> ᴀʟʟ ᴜsᴇʀ sᴇssɪᴏɴs</b></h2></blockquote>`,
        `<blockquote><p>ᴘᴀɢᴇ <b>${page + 1}</b></p></blockquote>`,
        `<hr/>`,
        `<blockquote>${table}</blockquote>`,
        `<hr/>`,
        `<blockquote><p>ᴛᴏᴛᴀʟ: <b>${numbers.length}</b> sᴇssɪᴏɴs</p></blockquote>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴀᴅᴍɪɴ ᴠɪᴇᴡ</footer></blockquote>`
    ].join('')

    const inlineKeyboard = []
    for (let i = 0; i < pageItems.length; i += 2) {
        const row = []
        const first = pageItems[i]
        row.push({ text: `✕ ${first}`, callback_data: `delsession_${userIdStr}_${first}` })
        const second = pageItems[i + 1]
        if (second) row.push({ text: `✕ ${second}`, callback_data: `delsession_${userIdStr}_${second}` })
        inlineKeyboard.push(row)
    }

    const navButtons = []
    if (start > 0) navButtons.push({ text: "← ᴘʀᴇᴠ", callback_data: `mysessions_${userIdStr}_${page - 1}` })
    if (end < numbers.length) navButtons.push({ text: "ɴᴇxᴛ →", callback_data: `mysessions_${userIdStr}_${page + 1}` })
    if (navButtons.length) inlineKeyboard.push(navButtons)
    inlineKeyboard.push([{ text: "⬅ ʙᴀᴄᴋ", callback_data: "admin_menu" }])

    await replaceWithRichText(chatId, html, { inline_keyboard: inlineKeyboard })
}

// ================= BROADCAST =================

async function runBroadcast(chatId, telegramId) {
    if (String(telegramId) !== String(config.OWNER_ID)) {
        const html = `<blockquote><h2><b><tg-emoji emoji-id="5258474669769497337">❗️</tg-emoji> Owner only.</b></h2></blockquote>`
        await replaceWithRichText(chatId, html, null)
        return
    }

    const html = [
        `<blockquote><h2><b><tg-emoji emoji-id="5260268501515377807">📣</tg-emoji> ʙʀᴏᴀᴅᴄᴀsᴛ</b></h2></blockquote>`,
        `<blockquote><p>sᴇɴᴅ ᴛʜᴇ ʙʀᴏᴀᴅᴄᴀsᴛ ᴍᴇssᴀɢᴇ</p></blockquote>`,
        `<blockquote><ul>` +
            `<li><tg-emoji emoji-id="5257965174979042426">📝</tg-emoji> ᴛᴇxᴛ</li>` +
            `<li><tg-emoji emoji-id="5258205968025525531">📸</tg-emoji> ᴘʜᴏᴛᴏ</li>` +
            `<li><tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴠɪᴅᴇᴏ</li>` +
            `<li><tg-emoji emoji-id="5258477770735885832">📄</tg-emoji> ᴅᴏᴄᴜᴍᴇɴᴛ</li>` +
        `</ul></blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴀᴅᴍɪɴ ᴘᴀɴᴇʟ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "❌ ᴄᴀɴᴄᴇʟ", callback_data: "admin_menu" }]
        ]
    }

    await replaceWithRichText(chatId, html, keyboard)
}


// ================= ADMIN PREMIUM APPROVAL COMMAND =================
// Usage: /approve USER_ID

bot.onText(/^\/approve(?:@\w+)?\s+(\d+)$/, async (msg, match) => {
    if (String(msg.from.id) !== String(config.OWNER_ID)) {
        return bot.sendMessage(msg.chat.id, "⛔ Owner only.");
    }

    const targetId = String(match[1]);
    const keys = Object.keys(PREMIUM_BANK_PRICES || {});

    if (keys.length !== 4) {
        return bot.sendMessage(msg.chat.id, "❌ Expected four Premium plans.");
    }

    const buttons = keys.map(key => ({
        text: "💎 " + (PREMIUM_BANK_PRICES[key].label || key),
        callback_data: "admin_approve_plan:" + targetId + ":" + key
    }));

    return bot.sendMessage(
        msg.chat.id,
        "Choose Premium for user ID: " + targetId,
        {
            reply_markup: {
                inline_keyboard: [
                    buttons.slice(0, 2),
                    buttons.slice(2, 4)
                ]
            }
        }
    );
});

// ================= CALLBACK HANDLER =================

bot.on("callback_query", async (callbackQuery) => {
    const chatId = callbackQuery.message.chat.id
    const messageId = callbackQuery.message.message_id
    const telegramId = callbackQuery.from.id
    const data = callbackQuery.data

    // COLD_PREMIUM_APPROVAL_FIXED_V1
    // Owner selects a plan first; access is saved only after selection.
    if (String(data).startsWith("admin_approve_plan:")) {
        if (String(telegramId) !== String(config.OWNER_ID)) {
            try { await bot.answerCallbackQuery(callbackQuery.id, { text: "Owner only." }); } catch {}
            return;
        }

        const parts = String(data).split(":");
        const targetId = parts[1];
        const planKey = parts[2];
        const plan = PREMIUM_BANK_PRICES && PREMIUM_BANK_PRICES[planKey];

        if (!/^\d+$/.test(targetId || "") || !plan) {
            try { await bot.answerCallbackQuery(callbackQuery.id, { text: "Invalid user or plan." }); } catch {}
            return;
        }

        try {
            // Paid tiers use the monthly access period; permanent stays permanent.
            const rec = __addPremium(String(targetId), planKey);

            // Preserve the exact selected tier name in the canonical premium.json.
            const premiumData = __readPremium();
            premiumData[String(targetId)] = {
                ...rec,
                plan: planKey,
                tier: planKey === 'god' ? 'god' : (planKey === 'permanent' ? 'god' : planKey),
                planName: plan.label || planKey,
                activatedAt: new Date().toISOString(),
                activatedBy: String(telegramId)
            };

            __writeJson(__PREMIUM_FILE, premiumData);
            __syncPremiumUsers();

            const expiry = rec.expiresAt
                ? new Date(rec.expiresAt).toDateString()
                : "Never";

            try {
                await bot.answerCallbackQuery(callbackQuery.id, { text: "Premium activated!" });
            } catch {}

            await bot.sendMessage(
                chatId,
                "✅ Premium activated successfully." +
                "\n👤 User ID: " + targetId +
                "\n💎 Plan: " + (plan.label || planKey) +
                "\n📅 Expires: " + expiry
            );

            try {
                await bot.sendMessage(
                    Number(targetId),
                    "🎉 Your Premium access has been activated!" +
                    "\n\n💎 Plan: " + (plan.label || planKey) +
                    "\n📅 Expires: " + expiry +
                    "\n\nThank you for choosing DEMON CORE."
                );
            } catch {
                await bot.sendMessage(
                    chatId,
                    "⚠️ Premium is active, but I couldn't message the user. They may need to start the bot first."
                );
            }
        } catch (err) {
            console.error("Premium approval error:", err);
            try { await bot.answerCallbackQuery(callbackQuery.id, { text: "Could not save Premium." }); } catch {}
            await bot.sendMessage(chatId, "❌ Activation failed. Check premium.json.");
        }

        return;
    }

    editState[chatId] = messageId
    console.log(chalk.blue("ᴄᴀʟʟʙᴀᴄᴋ →"), data)

    switch (data) {
        case "admin_menu": return sendAdminMenu(chatId)
        case "user_menu": return sendUserMenu(chatId)
        case "pair": return runPairWithGate(chatId, telegramId)
        case "cancel_pair": return cancelPair(chatId)
        case "delpair": return runDelPair(chatId, telegramId)
        case "runtime": return sendRuntime(chatId)
        case "stats": return sendStats(chatId, telegramId)
        case "thanks": return sendThanks(chatId)
        case "broadcast": return runBroadcast(chatId, telegramId)
        case "listpair": return runMySessions(chatId, telegramId)
        case "admin_stats": return sendAdminStats(chatId)
        case "premium_menu": return sendPremiumMenu(chatId)
        case "premium_stars": {
            try {
                await bot.answerCallbackQuery(callbackQuery.id, {
                    text: "Telegram Stars payment is coming soon. Please use Bank Payment for now.",
                    show_alert: true
                })
            } catch {}
            return
        }
        
        case "unban_check": { return bot.answerCallbackQuery(callbackQuery.id, { text: 'Use WhatsApp .probe instead.' });
            if (String(telegramId) !== String(OWNER_TG_ID) && !SUDO_IDS.includes(String(telegramId))) {
                return bot.sendMessage(chatId, "⛔ Owner/sudo only.")
            }
            const parts = (msg.text || "").split(" ")
            const num = (parts[1] || "").replace(/[^0-9]/g, "")
            if (!num || num.length < 10) {
                return bot.sendMessage(chatId, "Usage: /unban_check 2348012345678")
            }
            const jid = num + "@s.whatsapp.net"
            let banned = false
            try {
                const res = await waSock.onWhatsApp(jid)
                banned = !res || res.length === 0 || !res[0]?.exists
            } catch { banned = true }
            const appeal = "https://faq.whatsapp.com/1072171184871438"
            const text = banned
                ? `🔴 <b>${num} appears BANNED</b>\n\nOnly the account owner can appeal via in-app Request Review.\n\nSteps:\n1. Open WhatsApp on the banned phone\n2. Tap "Request review"\n3. Explain the situation, submit\n4. Wait 24h — no expedite\n\n<a href="${appeal}">Official appeal guide</a>`
                : `🟢 <b>${num} appears ACTIVE</b>\n\nNo ban detected. Account can send/receive normally.`
            await bot.sendMessage(chatId, text, { parse_mode: "HTML", disable_web_page_preview: true })
        }
        break
        case "premium_bank": return sendPremiumBank(chatId, telegramId)
    }

    if (data.startsWith('confirm_delete_')) {
        const sessionToDelete = data.replace('confirm_delete_', '')
        await disconnectSession(telegramId, sessionToDelete)
        try { await bot.answerCallbackQuery(callbackQuery.id, { text: `Session ${sessionToDelete} removed!` }) } catch {}
        return runDelPair(chatId, telegramId)
    }

    if (data.startsWith('delsession_')) {
        const parts = data.split('_')
        const targetUser = parts[1]
        const targetSession = parts[2]
        await disconnectSession(targetUser, targetSession)
        try { await bot.answerCallbackQuery(callbackQuery.id, { text: `Session ${targetSession} removed!` }) } catch {}
        return runMySessions(chatId, telegramId)
    }

    bot.answerCallbackQuery(callbackQuery.id)
})

// ================= CANCEL =================

bot.onText(/^\/cancel$/, async (msg) => {
    const chatId = msg.chat.id
    const telegramId = msg.from.id
    if (userStates[telegramId]) {
        delete userStates[telegramId]
        await cancelPair(chatId)
    }
})

// ================= TEXT INPUT =================

bot.on('message', async (msg) => {
    const chatId = msg.chat.id
    const telegramId = msg.from.id
    const text = msg.text

    if (!text || text.startsWith('/')) return

    const userState = userStates[telegramId]
    if (!userState) return

    if (userState.action === 'pairing') {
        let phoneNumber = text.trim().replace(/[^0-9]/g, '').toString()

        if (!phoneNumber || phoneNumber.length < 10) {
            const errTable = richTableHtml('<tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> ɪɴᴠᴀʟɪᴅ ɴᴜᴍʙᴇʀ', [
                ['Item', 'Value'],
                ['<tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> Received', `<code>${escapeHtml(text.trim()) || 'empty'}</code>`],
                ['<tg-emoji emoji-id="5258057130228849960">✅</tg-emoji> Expected', '<code>2348012345678</code>'],
                ['<tg-emoji emoji-id="5226513232549664618">🔢</tg-emoji> Min Digits', '<b>10</b>']
            ])

            const html = [
                `<blockquote><h2><b><tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> ɪɴᴠᴀʟɪᴅ ɴᴜᴍʙᴇʀ</b></h2></blockquote>`,
                `<blockquote><p>ᴘʟᴇᴀsᴇ ᴇɴᴛᴇʀ ᴀ ᴠᴀʟɪᴅ ᴘʜᴏɴᴇ ɴᴜᴍʙᴇʀ.</p></blockquote>`,
                `<hr/>`,
                `<blockquote>${errTable}</blockquote>`,
                `<hr/>`,
                `<blockquote><p>ᴛʏᴘᴇ <code>/cancel</code> ᴛᴏ ᴄᴀɴᴄᴇʟ</p></blockquote>`
            ].join('')

            await replaceWithRichText(chatId, html, null)
            return
        }

        if (phoneNumber.length === 10) phoneNumber = '234' + phoneNumber

        try {
            const { code } = await startSession(telegramId.toString(), phoneNumber.toString())

            if (!code) {
                const restoreTable = richTableHtml('<tg-emoji emoji-id="5258057130228849960">✅</tg-emoji> sᴇssɪᴏɴ ʀᴇsᴛᴏʀᴇᴅ', [
                    ['Item', 'Value'],
                    ['<tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> Number', `<code>${escapeHtml(phoneNumber)}</code>`],
                    ['<tg-emoji emoji-id="5440410042773824003">🔗</tg-emoji> Status', '<b>ᴀʟʀᴇᴀᴅʏ ᴘᴀɪʀᴇᴅ</b>'],
                    ['<tg-emoji emoji-id="5258420634785947640">🔄</tg-emoji> Action', '<b>ʀᴇsᴛᴏʀᴇᴅ</b>']
                ])

                const html = [
                    `<blockquote><h2><b><tg-emoji emoji-id="5258057130228849960">✅</tg-emoji> sᴇssɪᴏɴ ʀᴇsᴛᴏʀᴇᴅ</b></h2></blockquote>`,
                    `<blockquote><p>sᴇssɪᴏɴ ᴀʟʀᴇᴀᴅʏ ᴘᴀɪʀᴇᴅ — ʀᴇsᴛᴏʀᴇᴅ sᴜᴄᴄᴇssғᴜʟʟʏ.</p></blockquote>`,
                    `<hr/>`,
                    `<blockquote>${restoreTable}</blockquote>`,
                    `<hr/>`,
                    `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ</footer></blockquote>`
                ].join('')

                const keyboard = {
                    inline_keyboard: [
                        [{ text: "📂 ᴠɪᴇᴡ sᴇssɪᴏɴs", style: "danger", callback_data: "listpair" }],
                        [{ text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "user_menu" }]
                    ]
                }

                await replaceWithRichText(chatId, html, keyboard)
                delete userStates[telegramId]
                return
            }

            const pairCodeTable = richTableHtml('<tg-emoji emoji-id="5307843983102204243">🔑</tg-emoji> ᴘᴀɪʀɪɴɢ ᴄᴏᴅᴇ', [
                ['Item', 'Value'],
                ['<tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> Number', `<code>${escapeHtml(phoneNumber)}</code>`],
                ['<tg-emoji emoji-id="5307843983102204243">🔑</tg-emoji> Code', `<code>${escapeHtml(code)}</code>`],
                ['<tg-emoji emoji-id="5258258882022612173">⏲</tg-emoji> Validity', '<b>60 seconds</b>'],
                ['<tg-emoji emoji-id="5258474669769497337">❗️</tg-emoji> Action', '<b>ᴜsᴇ ɪᴛ ǫᴜɪᴄᴋʟʏ!</b>']
            ])

            const html = [
                `<blockquote><h2><b><tg-emoji emoji-id="5307843983102204243">🔑</tg-emoji> ᴘᴀɪʀɪɴɢ ᴄᴏᴅᴇ</b></h2></blockquote>`,
                `<blockquote><p>ᴜsᴇ ᴛʜɪs ᴄᴏᴅᴇ ǫᴜɪᴄᴋʟʏ ʙᴇғᴏʀᴇ ɪᴛ ᴇxᴘɪʀᴇs:</p></blockquote>`,
                `<hr/>`,
                `<blockquote>${pairCodeTable}</blockquote>`,
                `<hr/>`,
                `<blockquote><p><tg-emoji emoji-id="5258474669769497337">❗️</tg-emoji> ᴛʜɪs ᴄᴏᴅᴇ ɪs ᴠᴀʟɪᴅ ғᴏʀ <b>60 sᴇᴄᴏɴᴅs</b> ᴏɴʟʏ!</p></blockquote>`,
                `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴅᴇᴍᴏɴ ᴄᴏʀᴇ</footer></blockquote>`
            ].join('')

            const keyboard = {
                inline_keyboard: [
                    [{ text: "📋 Copy Code", copy_text: { text: code } }],
                    [{ text: "📂 ᴠɪᴇᴡ sᴇssɪᴏɴs", style: "danger", callback_data: "listpair" }],
                    [{ text: "⬅ ʙᴀᴄᴋ", style: "primary", callback_data: "user_menu" }]
                ]
            }

            await replaceWithRichText(chatId, html, keyboard)
            delete userStates[telegramId]

        } catch (err) {
            console.log(err.stack)

            const errTable = richTableHtml('<tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> ᴘᴀɪʀ ᴇʀʀᴏʀ', [
                ['Item', 'Value'],
                ['<tg-emoji emoji-id="5258020476977946656">📞</tg-emoji> Number', `<code>${escapeHtml(phoneNumber)}</code>`],
                ['<tg-emoji emoji-id="5287595522993991899">💬</tg-emoji> Reason', `<code>${escapeHtml((err.message || 'Unknown error').slice(0, 200))}</code>`]
            ])

            const html = [
                `<blockquote><h2><b><tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> ᴇʀʀᴏʀ</b></h2></blockquote>`,
                `<blockquote><p>ᴄᴏᴜʟᴅ ɴᴏᴛ ᴄᴏᴍᴘʟᴇᴛᴇ ᴘᴀɪʀɪɴɢ.</p></blockquote>`,
                `<hr/>`,
                `<blockquote>${errTable}</blockquote>`,
                `<hr/>`,
                `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴛʀʏ ᴀɢᴀɪɴ ᴏʀ ᴄᴏɴᴛᴀᴄᴛ sᴜᴘᴘᴏʀᴛ</footer></blockquote>`
            ].join('')

            await replaceWithRichText(chatId, html, null)
            delete userStates[telegramId]
        }
    }
})

// ================= SLASH COMMANDS =================

bot.onText(/^\/menu$/, async (msg) => {
    const chatId = msg.chat.id
    const telegramId = msg.from.id
    if (String(telegramId) === String(config.OWNER_ID)) await sendAdminMenu(chatId)
    else await sendUserMenu(chatId)
})

bot.onText(/^\/pair$/, async (msg) => {
    const chatId = msg.chat.id
    const telegramId = msg.from.id
    await runPairWithGate(chatId, telegramId)
})

bot.onText(/^\/runtime$/, async (msg) => {
    const chatId = msg.chat.id
    await sendRuntime(chatId)
})

bot.onText(/^\/stats$/, async (msg) => {
    const chatId = msg.chat.id
    const telegramId = msg.from.id
    await sendStats(chatId, telegramId)
})

bot.onText(/^\/premium$/, async (msg) => {
    const chatId = msg.chat.id
    await sendPremiumMenu(chatId)
})

bot.onText(/^\/adminmenu$/, async (msg) => {
    const chatId = msg.chat.id
    const telegramId = msg.from.id
    if (telegramId.toString() !== config.OWNER_ID) {
        const html = [
            `<blockquote><h2><b><tg-emoji emoji-id="5258453452631056344">❌</tg-emoji> ᴀᴄᴄᴇss ᴅᴇɴɪᴇᴅ</b></h2></blockquote>`,
            `<blockquote><p>ʏᴏᴜ ᴀʀᴇ ɴᴏᴛ ᴀᴜᴛʜᴏʀɪᴢᴇᴅ.</p></blockquote>`
        ].join('')
        await replaceWithRichText(chatId, html, null)
        return
    }
    await sendAdminMenu(chatId)
})



// ================= ERROR HANDLING =================

bot.on("polling_error", (err) => {
    console.log(chalk.red("ᴘᴏʟʟɪɴɢ ᴇʀʀᴏʀ:"), err.message)
})

console.log(chalk.bgBlack.magenta.bold(` ᴅᴇᴍᴏɴ ᴄᴏʀᴇ
[ꜰʀᴇᴇ ᴍᴏᴅᴇ ᴀᴄᴛɪᴠᴇ — ɴᴏ ᴘʀᴇᴍɪᴜᴍ ʀᴇǫᴜɪʀᴇᴅ]`))


// ═════ BAN CHECK (TG) ═════
const BANCHECK_TG = true
const BAN_TYPES_TG = { temporary: "⏳ Temporary", permanent: "🔴 Permanent", restricted: "🟡 Restricted", unknown: "⚪ Unknown" }
const BAN_REASONS_TG = { spam: "Bulk/spam", unofficial: "Unofficial app", automation: "Automation", reports: "Mass reports", newaccount: "New account", repeated: "Repeated", content: "Content", unknown: "Unknown" }

async function tgDetectBan(number) {
    const digits = String(number).replace(/[^0-9]/g, "")
    if (!digits || digits.length < 10) return { status: "INVALID", digits }
    if (!waSock) return { status: "UNKNOWN", digits, error: "WA socket not ready" }
    const jid = digits + "@s.whatsapp.net"
    try {
        const r = await waSock.onWhatsApp(jid)
        const hit = Array.isArray(r) ? r[0] : r
        if (hit?.exists) return { status: "ACTIVE", digits, jid }
    } catch (e) { return { status: "UNKNOWN", digits, error: e.message } }
    return { status: "BANNED_OR_UNREGISTERED", digits, jid }
}

function tgBuildAppeal(type, reason, digits) {
    const num = "+" + digits
    const R = {
        spam: `Dear WhatsApp Support Team,\n\nI am writing to request a review of my account associated with phone number ${num}.\n\nI understand that my account may have been flagged for bulk or repetitive messaging. This was not intentional. I have reviewed WhatsApp's Terms of Service and I will only message contacts who have saved my number and expect to hear from me. I have stopped all bulk sending.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`,
        unofficial: `Dear WhatsApp Support Team,\n\nMy WhatsApp account with phone number ${num} has been banned. I understand this may be because I was using a third-party app.\n\nI was not aware this violated your Terms of Service. I have now uninstalled that app and I am using only the official WhatsApp Messenger. I will not use any unofficial apps again.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`,
        automation: `Dear WhatsApp Support Team,\n\nI am requesting a review of my WhatsApp account with phone number ${num}, which was recently banned.\n\nI understand that my account may have been flagged for automated activity. I have stopped using all automation tools and I am using WhatsApp only through the official app. I have read the Terms of Service carefully and I will follow them strictly.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`,
        reports: `Dear WhatsApp Support Team,\n\nMy WhatsApp account with phone number ${num} has been banned, and I believe this may be due to multiple user reports.\n\nI have not engaged in spam, scams, or harassment. I use WhatsApp only to communicate with people I know. I have reviewed your policies and I am committed to following them.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`,
        newaccount: `Dear WhatsApp Support Team,\n\nMy WhatsApp account with phone number ${num} was recently banned. I understand that new accounts can be flagged for suspicious activity.\n\nI created this account for personal communication only. I have not sent bulk messages, used automation, or violated your Terms of Service.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`,
        repeated: `Dear WhatsApp Support Team,\n\nI am writing to respectfully request a final review of my WhatsApp account with phone number ${num}.\n\nI take full responsibility for any previous violations. Since the last ban, I have changed my behaviour completely — no automation, no bulk messages, only contacting people who have saved my number.\n\nI am asking for one final chance. I am committed to following your Terms of Service.\n\nThank you,\n[Your Name]`,
        content: `Dear WhatsApp Support Team,\n\nMy WhatsApp account with phone number ${num} has been banned, and I believe it may be related to content that was reported.\n\nI did not intend to share anything that violates your policies. I have reviewed the Terms of Service and I understand what is not allowed.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`,
        unknown: `Dear WhatsApp Support Team,\n\nI am writing to request a review of my WhatsApp account with phone number ${num}, which was recently banned.\n\nI believe this may be a mistake. I use WhatsApp only for personal communication and I have not engaged in spam, bulk messaging, or unauthorised apps.\n\nPlease review my account and restore access.\n\nThank you,\n[Your Name]`
    }
    return R[reason] || R.unknown
}

bot.onText(/\/bancheck(?:@\w+)?(?:\s+(.+))?/, async (msg, match) => {
    const chatId = msg.chat.id
    const tgId = String(msg.from.id)
    const _OWNER_ID = String(process.env.OWNER_ID || (config && config.OWNER_ID) || '8638513243');
    if (String(tgId) !== _OWNER_ID) return bot.sendMessage(chatId, '❌ Owner only.').catch(() => {})
    const raw = (match[1] || "").trim()
    if (!raw) return bot.sendMessage(chatId, "Usage: /bancheck 2348012345678")
    const res = await tgDetectBan(raw)
    if (res.status === "INVALID") return bot.sendMessage(chatId, "❌ Invalid number")
    const statusLine = res.status === "ACTIVE" ? "🟢 ACTIVE" : res.status === "BANNED_OR_UNREGISTERED" ? "🔴 BANNED / UNREGISTERED" : "⚪ UNKNOWN"
    const text = `<b>🔍 Ban Check</b>\n\nNumber: <code>${res.digits}</code>\nStatus: ${statusLine}\n\n${res.status === "BANNED_OR_UNREGISTERED" ? "⚠️ Number not resolving. Generate appeal:\n<code>/appeal " + res.digits + " permanent spam</code>\n\nTypes: temporary | permanent | restricted\nReasons: spam | unofficial | automation | reports | newaccount | repeated | content | unknown" : "✅ Account is active."}`
    return bot.sendMessage(chatId, text, { parse_mode: "HTML" })
})

bot.onText(/\/appeal(?:@\w+)?\s+(\S+)\s*(\S*)\s*(\S*)/, async (msg, match) => {
    const chatId = msg.chat.id
    const tgId = String(msg.from.id)
    const _OWNER_ID = String(process.env.OWNER_ID || (config && config.OWNER_ID) || '8638513243');
    if (String(tgId) !== _OWNER_ID) return bot.sendMessage(chatId, '❌ Owner only.').catch(() => {})
    const digits = String(match[1] || "").replace(/[^0-9]/g, "")
    const type = (match[2] || "unknown").toLowerCase()
    const reason = (match[3] || "unknown").toLowerCase()
    if (!digits || digits.length < 10) return bot.sendMessage(chatId, "❌ Invalid number")
    const body = tgBuildAppeal(type, reason, digits)
    const guide = `<b>📩 Appeal Template</b>\n\nType: <code>${type}</code> · Reason: <code>${reason}</code>\n\n<b>Body:</b>\n<pre>${body}</pre>\n\n<b>How to submit (critical):</b>\n1. Open WhatsApp on the banned phone\n2. Tap \"Request review\" (not \"Contact us\")\n3. Verify with 6-digit SMS code\n4. Paste body above (remove [Your Name])\n5. Submit <b>once</b> — do not resubmit\n6. Wait 24h — do not reinstall or login repeatedly\n\n⚠️ Email support@whatsapp.com is <b>fallback only</b>. In-app review is the only channel that changes the decision.\n⚠️ No \"Request review\" button = final ban. No appeal will work.`
    return bot.sendMessage(chatId, guide, { parse_mode: "HTML" })
})



// ================= GIFT PREMIUM (v17) =================

bot.onText(/^\/gift(?:@\w+)?(?:\s+(.+))?$/, async (msg, match) => {
  const chatId = msg.chat.id
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.').catch(() => {})
  const raw = (match[1] || '').trim()
  if (!raw) {
    return bot.sendMessage(chatId,
      '⛧ GIFT PREMIUM\n\n' +
      'Usage:\n' +
      '/gift <id> <days>        → PRO for N days\n' +
      '/gift <id> <tier> <days> → custom tier for N days\n' +
      '/gift <id> god           → GOD permanent\n\n' +
      'Tiers: pro · elite · reseller · god\n' +
      'Days: 1-3650\n\n' +
      'Examples:\n' +
      '/gift 8638513243 7\n' +
      '/gift 8638513243 elite 30\n' +
      '/gift 8638513243 god'
    ).catch(() => {})
  }

  const parts = raw.split(/\s+/)
  const target = parts[0].replace(/\D/g, '')
  if (!target || target.length < 5) return bot.sendMessage(chatId, '❌ invalid user id').catch(() => {})

  let tier = 'pro'
  let days = null

  if (parts.length === 2) {
    const a1 = parts[1].toLowerCase()
    if (a1 === 'god' || a1 === 'permanent') { tier = 'god'; days = null }
    else { const d = parseInt(parts[1], 10); if (isNaN(d)) return bot.sendMessage(chatId, '❌ invalid days').catch(() => {}); days = d }
  } else if (parts.length >= 3) {
    tier = parts[1].toLowerCase()
    if (tier === 'god' || tier === 'permanent') { tier = 'god'; days = null }
    else { days = parseInt(parts[2], 10) }
  }

  if (!['pro','elite','reseller','god'].includes(tier)) return bot.sendMessage(chatId, '❌ invalid tier — pro / elite / reseller / god').catch(() => {})
  if (tier !== 'god' && (!days || isNaN(days) || days < 1 || days > 3650)) return bot.sendMessage(chatId, '❌ days must be 1-3650').catch(() => {})

  const now = Date.now()
  const expiresAt = tier === 'god' ? null : now + days * 86400000
  const premium = __readPremium()
  const old = premium[String(target)]
  const planForFile = tier === 'god' ? 'permanent' : tier

  premium[String(target)] = {
    plan: planForFile,
    tier: tier,
    addedAt: old && old.addedAt ? old.addedAt : now,
    expiresAt: expiresAt,
    planName: tier.toUpperCase() + (tier === 'god' ? '' : ' · ' + days + 'd'),
    activatedAt: new Date().toISOString(),
    activatedBy: String(msg.from.id),
    gifted: true,
  }

  __writeJson(__PREMIUM_FILE, premium)
  __syncPremiumUsers()

  const expStr = expiresAt ? new Date(expiresAt).toISOString().slice(0, 10) : 'never'
  const durStr = tier === 'god' ? 'permanent' : (days + ' day' + (days === 1 ? '' : 's'))

  await bot.sendMessage(chatId,
    '⛧ GIFT SENT\n\n' +
    '🎁 Recipient: ' + target + '\n' +
    '👑 Tier: ' + tier.toUpperCase() + '\n' +
    '⏱ Duration: ' + durStr + '\n' +
    '📅 Expires: ' + expStr + '\n\n' +
    'On WhatsApp → .mytier to confirm tier\n' +
    'On Telegram → /mypremium to confirm'
  ).catch(() => {})

  try {
    await bot.sendMessage(Number(target),
      '⛧ YOU RECEIVED A GIFT\n\n' +
      '🎁 Tier: ' + tier.toUpperCase() + '\n' +
      '⏱ ' + durStr + '\n' +
      '📅 Expires: ' + expStr + '\n\n' +
      'Check /mypremium to confirm.'
    )
  } catch (e) {}
})

bot.onText(/^\/ungift(?:@\w+)?(?:\s+(.+))?$/, async (msg, match) => {
  const chatId = msg.chat.id
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.').catch(() => {})
  const target = (match[1] || '').replace(/\D/g, '')
  if (!target) return bot.sendMessage(chatId, '❌ /ungift <id>').catch(() => {})
  const premium = __readPremium()
  if (!premium[String(target)]) return bot.sendMessage(chatId, '❌ ' + target + ' not premium').catch(() => {})
  const old = premium[String(target)]
  delete premium[String(target)]
  __writeJson(__PREMIUM_FILE, premium)
  __syncPremiumUsers()
  await bot.sendMessage(chatId,
    '⛧ GIFT REVOKED\n\n' +
    '🎁 ' + target + '\n' +
    '👑 was: ' + ((old.tier || old.plan || 'unknown') + '').toUpperCase() + '\n\n' +
    'Now on FREE.'
  ).catch(() => {})
})

module.exports = { bot, config, SESSIONS_ROOT, ITEMS_PER_PAGE }

// ================= OWNER-ONLY PREMIUM APPROVAL (v4) =================
const __OWNER = "8638513243";
const __PREMIUM_FILE = require('path').join(__dirname, 'premium.json');
const __PREMIUM_USERS_FILE = require('path').join(__dirname, 'premium-users.json');
const __MONTH_MS = 30 * 24 * 60 * 60 * 1000;

global.__tgUserCache = global.__tgUserCache || {};
bot.on('message', (msg) => {
  try { if (msg?.from?.id && msg?.from?.username) global.__tgUserCache[msg.from.username.toLowerCase()] = msg.from.id; } catch(e) {}
});

function __isOwner(id) { return String(id) === __OWNER; }
function __readJson(p, def) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch(e) { return def; } }
function __writeJson(p, d) { fs.writeFileSync(p, JSON.stringify(d, null, 2)); }

function __readPremium() {
  const raw = __readJson(__PREMIUM_FILE, {});
  const out = {};
  if (Array.isArray(raw)) { for (const id of raw) out[String(id)] = { plan: 'permanent', addedAt: Date.now(), expiresAt: null }; }
  else if (typeof raw === 'object' && raw !== null) {
    for (const [id, val] of Object.entries(raw)) {
      if (val === true) out[id] = { plan: 'permanent', addedAt: Date.now(), expiresAt: null };
      else if (typeof val === 'object' && val !== null) out[id] = val;
      else out[id] = { plan: 'permanent', addedAt: Date.now(), expiresAt: null };
    }
  }
  return out;
}

function __syncPremiumUsers() {
  const premium = __readPremium();
  const now = Date.now();
  const active = [];
  for (const [id, rec] of Object.entries(premium)) { if (rec.expiresAt && now > rec.expiresAt) continue; active.push(String(id)); }
  __writeJson(__PREMIUM_USERS_FILE, active);
  __writeJson(__PREMIUM_FILE, premium);
  return active;
}

function __addPremium(id, plan) {
  const premium = __readPremium();
  const now = Date.now();
  const old = premium[String(id)];

  const durations = {
    monthly: 1,
    starter: 1,
    pro: 1,
    elite: 1,
    reseller: 1
  };

  let rec;

  if (plan === "permanent" || plan === "god") {
    rec = {
      plan: "permanent",
      addedAt: old && old.addedAt ? old.addedAt : now,
      expiresAt: null
    };
  } else {
    const months = durations[plan];
    if (!months) throw new Error("Unknown Premium plan: " + plan);

    const oldExpiry = old && old.expiresAt ? Number(old.expiresAt) : 0;
    const start = oldExpiry > now ? oldExpiry : now;

    rec = {
      plan: plan,
      addedAt: old && old.addedAt ? old.addedAt : now,
      expiresAt: start + (months * __MONTH_MS)
    };
  }

  premium[String(id)] = rec;
  __writeJson(__PREMIUM_FILE, premium);
  __syncPremiumUsers();
  return rec;
}

function __removePremium(id) {
  const premium = __readPremium();
  delete premium[String(id)];
  __writeJson(__PREMIUM_FILE, premium);
  __syncPremiumUsers();
}

// ===== PREMIUM EXPIRY + WHATSAPP DISCONNECT =====
async function __checkPremiumExpiryAndReminders() {
  const now = Date.now();
  const premium = __readPremium();
  let changed = false;

  const thresholds = [
    { days: 30, lower: 7 },
    { days: 7, lower: 5 },
    { days: 5, lower: 1 },
    { days: 1, lower: 0 }
  ];

  for (const [id, rec] of Object.entries(premium)) {
    if (__isOwner(id) || !rec || typeof rec !== "object") continue;
    if (rec.expiresAt == null) continue;

    let expiry = Number(rec.expiresAt);
    if (!Number.isFinite(expiry)) expiry = Date.parse(rec.expiresAt);
    if (!Number.isFinite(expiry)) continue;

    // Expired: disconnect and remove all saved WhatsApp sessions.
    if (expiry <= now) {
      const phones = new Set();
      const prefix = String(id) + "-";

      try {
        for (const key of activeSockets.keys()) {
          if (String(key).startsWith(prefix)) {
            phones.add(String(key).slice(prefix.length));
          }
        }
      } catch (e) {}

      try {
        const userPath = require("path").join(__dirname, "sessions", String(id));
        const diskFs = require("fs");
        if (diskFs.existsSync(userPath)) {
          for (const phone of diskFs.readdirSync(userPath)) {
            const full = require("path").join(userPath, phone);
            if (diskFs.statSync(full).isDirectory()) phones.add(phone);
          }
        }
      } catch (e) {}

      for (const phone of phones) {
        await disconnectSession(String(id), String(phone)).catch(() => {});
      }

      if (!rec.expiredNotified) {
        try {
          await bot.sendMessage(
            String(id),
            "⛔ Your DEMON CORE Premium subscription has expired. Your WhatsApp session has been disconnected and its saved pairing credentials removed. Renew Premium to pair again."
          );
          rec.expiredNotified = true;
          changed = true;
        } catch (e) {}
      }
      continue;
    }

    const daysRemaining = Math.ceil((expiry - now) / (24 * 60 * 60 * 1000));
    const window = thresholds.find(w => daysRemaining === w.days);

    if (!window) continue;

    rec.reminders = rec.reminders && typeof rec.reminders === "object"
      ? rec.reminders
      : {};

    const reminderKey = String(window.days);
    if (rec.reminders[reminderKey]) continue;

    let message;
    if (window.days === 30) {
      message = "⏳ Your DEMON CORE Premium subscription expires in 30 days. Renew before expiry to keep your WhatsApp session connected.";
    } else if (window.days === 7) {
      message = "⏳ Your DEMON CORE Premium subscription expires in 7 days (one week). Renew before expiry to keep your WhatsApp session connected.";
    } else if (window.days === 5) {
      message = "⏳ Your DEMON CORE Premium subscription expires in 5 days. Renew before expiry to keep your WhatsApp session connected.";
    } else {
      message = "⚠️ Your DEMON CORE Premium subscription expires tomorrow. Renew now to avoid disconnection.";
    }

    try {
      await bot.sendMessage(String(id), message);
      rec.reminders[reminderKey] = true;
      changed = true;
    } catch (e) {}
  }

  if (changed) {
    __writeJson(__PREMIUM_FILE, premium);
    __syncPremiumUsers();
  }
}

// Run once after startup, then check hourly.
if (!global.__COLD_PREMIUM_EXPIRY_TIMER) {
  global.__COLD_PREMIUM_EXPIRY_TIMER = setInterval(() => {
    __checkPremiumExpiryAndReminders().catch(e =>
      console.error("[PREMIUM EXPIRY CHECK]", e.message)
    );
  }, 60 * 1000);

  setTimeout(() => {
    __checkPremiumExpiryAndReminders().catch(e =>
      console.error("[PREMIUM EXPIRY STARTUP]", e.message)
    );
  }, 10000);
}


async function __resolveTarget(identifier) {
  if (!identifier) return null;
  if (/^\d+$/.test(identifier)) return String(identifier);
  const uname = String(identifier).replace(/^@/, '').toLowerCase();
  if (global.__tgUserCache[uname]) return String(global.__tgUserCache[uname]);
  try { const chat = await bot.getChat('@' + uname); if (chat?.id) { global.__tgUserCache[uname] = chat.id; return String(chat.id); } } catch(e) {}
  return null;
}

// Old duplicate /approve handler disabled: approval must use the plan buttons.

bot.onText(/^\/mypremium(?:@\w+)?$/, async (msg) => {
  const userId = String(msg.from.id);
  const premium = __readPremium();
  const rec = premium[userId];

  if (!rec || (rec.expiresAt && Number(rec.expiresAt) <= Date.now())) {
    return bot.sendMessage(
      msg.chat.id,
      "ℹ️ Your account is currently on the Free plan.\n\nUse /premium to view Premium plans."
    );
  }

  const planName = rec.planName || rec.plan || "Premium";
  const expiry = rec.expiresAt
    ? new Date(Number(rec.expiresAt)).toDateString()
    : "Never (Permanent)";

  return bot.sendMessage(
    msg.chat.id,
    "💎 Your Premium is active!" +
    "\n📋 Plan: " + planName +
    "\n📅 Expires: " + expiry
  );
});

bot.onText(/^\/revoke(?:\s+(@?\S+))?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.');
  if (!match[1]) return bot.sendMessage(chatId, 'Usage: /revoke <id or @username>');
  const id = await __resolveTarget(match[1]);
  if (!id) return bot.sendMessage(chatId, `❌ Could not find "${match[1]}".`);
  try { __removePremium(id); await bot.sendMessage(chatId, `✅ Premium revoked from ${id}`); }
  catch(e) { await bot.sendMessage(chatId, `❌ ${e.message}`); }
});

bot.onText(/^\/premiumlist$/, async (msg) => {
  const chatId = msg.chat.id;
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.');
  const premium = __readPremium();
  const now = Date.now();
  const active = [], expired = [];
  for (const [id, rec] of Object.entries(premium)) {
    const exp = rec.expiresAt ? new Date(rec.expiresAt).toDateString() : 'never';
    const line = `• ${id} — ${rec.plan} — expires ${exp}`;
    if (rec.expiresAt && now > rec.expiresAt) expired.push(line); else active.push(line);
  }
  let text = '💎 *Active premium users:*\n' + (active.length ? active.join('\n') : 'None');
  if (expired.length) text += '\n\n⌛ *Expired:*\n' + expired.join('\n');
  await bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
});

bot.onText(/^\/users(?:@\w+)?(?:\s+(\d+))?$/, async (msg, match) => {
    if (!__isOwner(msg.from.id)) return bot.sendMessage(msg.chat.id, 'owner only.');
    const n = Math.min(parseInt(match[1] || '20', 10) || 20, 50);
    const all = newUser.listAll().slice(0, n);
    const total = newUser.count();
    if (!all.length) return bot.sendMessage(msg.chat.id, 'no users tracked yet.');
    const lines = all.map((u, i) => (i+1) + '. ' + ([u.firstName, u.lastName].filter(Boolean).join(' ') || 'Unknown') + ' — ' + (u.username ? '@' + u.username : 'no @') + ' — ' + u.id);
    await bot.sendMessage(msg.chat.id, '👥 USERS (latest ' + all.length + ' of ' + total + ')\n\n' + lines.join('\n'));
});

bot.onText(/^\/prune$/, async (msg) => {
  if (!__isOwner(msg.from.id)) return bot.sendMessage(msg.chat.id, '❌ Owner only.');
  const active = __syncPremiumUsers();
  await bot.sendMessage(msg.chat.id, `✅ Synced. ${active.length} active premium users.`);
});

setInterval(() => { try { __syncPremiumUsers(); } catch(e) {} }, 60 * 60 * 1000);
// =====================================================================



// ===== COLD RESTRICT MODE PATCH =====
(() => {
    const fs = require("fs");
    const path = require("path");

    const RESTRICT_FILE = path.join(__dirname, "restrict-mode.json");
    const RESTRICT_OWNER = process.env.OWNER_ID || "8638513243";

    function readRestrictMode() {
        try {
            const data = JSON.parse(fs.readFileSync(RESTRICT_FILE, "utf8"));
            return data.enabled === true;
        } catch {
            return false;
        }
    }
    global.__isRestrictOn = readRestrictMode;

    function writeRestrictMode(enabled) {
        fs.writeFileSync(
            RESTRICT_FILE,
            JSON.stringify({ enabled: Boolean(enabled) }, null, 2)
        );
    }

    // Owner-only command to turn Restrict Mode on or off.
    bot.onText(/^\/restrict(?:@\w+)?\s+(on|off)$/i, async (msg, match) => {
        const userId = String(msg.from.id);

        if (userId !== RESTRICT_OWNER) {
            return bot.sendMessage(
                msg.chat.id,
                "⛔ Only the bot owner can change Restrict Mode."
            );
        }

        const enabled = match[1].toLowerCase() === "on";

        try {
            writeRestrictMode(enabled);
            await bot.sendMessage(
                msg.chat.id,
                enabled
                    ? "🔒 Restrict Mode is now ON. Free users are blocked from commands, pairing, and bot buttons."
                    : "🔓 Restrict Mode is now OFF. Free users can use the bot again."
            );
        } catch (err) {
            console.error("Could not save Restrict Mode:", err);
            await bot.sendMessage(msg.chat.id, "❌ Could not save Restrict Mode.");
        }
    });

    // Intercept Telegram updates before the existing command and button handlers.
    if (typeof bot.processUpdate !== "function") {
        console.error("Restrict Mode: bot.processUpdate is unavailable.");
        return;
    }

    const originalProcessUpdate = bot.processUpdate.bind(bot);

    bot.processUpdate = function(update) {
        try {
            if (!readRestrictMode() || !update) {
                return originalProcessUpdate(update);
            }

            const message = update.message;
            const callbackQuery = update.callback_query;

            const from = message?.from || callbackQuery?.from;
            if (!from) {
                return originalProcessUpdate(update);
            }

            const userId = String(from.id);

            // Owner and active premium users are never blocked.
            const premiumRecords = typeof __readPremium === "function" ? __readPremium() : {};
            const premiumRecord = premiumRecords && premiumRecords[userId];
            const expiryValue = premiumRecord?.expiresAt;
            const expiryMs = expiryValue == null || expiryValue === ""
                ? null
                : (typeof expiryValue === "number" ? expiryValue : Date.parse(expiryValue));
            const hasActivePremium = !!premiumRecord &&
                (expiryMs === null || (!Number.isNaN(expiryMs) && expiryMs > Date.now()));

            if (userId === RESTRICT_OWNER || hasActivePremium) {
                return originalProcessUpdate(update);
            }

            const _txt = (message && message.text ? message.text : '').trim();
            const _cmd = (_txt.split(' ').filter(Boolean)[0] || '').split('@')[0].toLowerCase();
            const _allowCmds = ['/start','/help','/menu','/premium','/buy','/myid','/refer','/myrefer','/leaderboard','/mypremium'];
            const _allowCb = ['user_menu','premium_menu','premium_stars','premium_bank','thanks','runtime','stats'];
            if (_allowCmds.includes(_cmd) || (callbackQuery && callbackQuery.data && _allowCb.includes(callbackQuery.data))) {
                return originalProcessUpdate(update);
            }

            const chatId =
                message?.chat?.id ||
                callbackQuery?.message?.chat?.id;

            if (callbackQuery?.id) {
                bot.answerCallbackQuery(callbackQuery.id, {
                    text: "🔒 Premium access required. Contact @COLDFX26 or @Coldbooking_bot.",
                    show_alert: true
                });
            }

            if (chatId) {
                bot.sendMessage(
                chatId,
                "🔒 <b>DEMON CORE — PREMIUM ACCESS</b>\n\n" +
                "The bot is currently restricted to Premium members.\n\n" +
                "To continue using the bot, please upgrade to Premium.\n\n" +
                "💎 Premium Contact: @COLDFX26\n" +
                "🛟 Support Bot: @Coldbooking_bot\n\n" +
                "If you've already paid, but your Premium access hasn't been activated yet, " +
                "please contact support and provide your payment proof.\n\n" +
                "Thank you for supporting DEMON CORE.",
                { parse_mode: "HTML" }
            ).catch(err => console.error("Restrict notice failed:", err));
            }

            // Do not pass this update to any existing command, pairing,
            // or callback handler.
            return;
        } catch (err) {
            console.error("Restrict Mode error:", err);
            return originalProcessUpdate(update);
        }
    };

    console.log("✅ Restrict Mode patch loaded.");
})();


// ===== REFERRAL SYSTEM (auto-injected) =====
function _refKey(msg) { return "tg:" + msg.from.id; }
function _refName(msg) { return msg.from.first_name || msg.from.username || "unknown"; }

bot.onText(/^\/refer(?:@\w+)?\s+(\S+)$/, async (msg, match) => {
  try {
    const code = (match[1] || "").trim().toUpperCase();
    if (!code) return bot.sendMessage(msg.chat.id, "❌ /refer <CODE>");
    const k = _refKey(msg);
    gateRef.touchUser(k, _refName(msg));
    const r = gateRef.applyReferral(k, code);
    if (!r.ok) return bot.sendMessage(msg.chat.id, "⛧ " + r.reason + " ⛧");
    const invId = r.inviterJid.startsWith("tg:") ? r.inviterJid.slice(3) : r.inviterJid;
    bot.sendMessage(msg.chat.id, "✅ bound to " + invId + " (they have " + r.count + " refs)");
  } catch (e) { bot.sendMessage(msg.chat.id, "err: " + e.message); }
});

bot.onText(/^\/myrefer(?:@\w+)?$/, async (msg) => {
  try {
    const k = _refKey(msg);
    gateRef.touchUser(k, _refName(msg));
    const u = gateRef.loadUsers()[k] || {};
    const txt = "⛧ YOUR REFERRAL ⛧\n" +
      "code: " + (u.referralCode || "none") + "\n" +
      "count: " + (u.referralCount || 0) + "\n" +
      "referred by: " + (u.referredBy || "none") + "\n" +
      "premium until: " + (u.premiumUntil ? new Date(u.premiumUntil).toISOString() : "none");
    bot.sendMessage(msg.chat.id, txt);
  } catch (e) { bot.sendMessage(msg.chat.id, "err: " + e.message); }
});

bot.onText(/^\/leaderboard(?:@\w+)?(?:\s+(top|bottom))?$/, async (msg, match) => {
  try {
    const mode = (match[1] || "top").toLowerCase();
    const lb = gateRef.leaderboard(mode);
    const txt = "⛧ REFERRAL LEADERBOARD ⛧\n" + (lb.length ? lb.join("\n") : "no refs yet");
    bot.sendMessage(msg.chat.id, txt);
  } catch (e) { bot.sendMessage(msg.chat.id, "err: " + e.message); }
});

bot.onText(/^\/myusers(?:@\w+)?$/, async (msg) => {
  try {
    if (String(msg.from.id) !== String(process.env.OWNER_ID)) return bot.sendMessage(msg.chat.id, "owner only");
    const s = gateRef.stats();
    bot.sendMessage(msg.chat.id, "total: " + s.total + "\nverified: " + s.verified + "\nactive today: " + s.activeToday + "\nnew this week: " + s.newThisWeek + "\npremium: " + s.withPremium);
  } catch (e) { bot.sendMessage(msg.chat.id, "err: " + e.message); }
});
// ===== END REFERRAL =====
