// =================== FILE: telegram-bot.js ===================

require('dotenv').config()

const config = require('./config')
const TelegramBot = require('node-telegram-bot-api')
const { restoreSessions, startSession, disconnectSession, isSessionRegistered, activeSockets } = require('./rentbot.js')

const fs = require('fs-extra')
const path = require('path')
const chalk = require('chalk')
const axios = require('axios')

// ================= BASIC SETUP =================

const bot = new TelegramBot(process.env.TELEGRAM_TOKEN, { polling: true })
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

const PREMIUM_CONTACT = '8638513243'

const PREMIUM_STARS = {
    monthly: 100,
    permanent: 500,
}

const PREMIUM_BANK_PRICES = {
    monthly: 6000,
    permanent: 15000,
}

// ================= BOOT =================

const startTime = Date.now()
restoreSessions()
console.log(chalk.green("ᴄᴏᴅᴇᴅ ʙᴜɢ ɪꜱ ᴏɴʟɪɴᴇ - ꜰʀᴇᴇ ᴍᴏᴅᴇ"))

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
    const id = String(userId)
    if (String(id) === String(config.OWNER_ID)) return true
    const data = getPremiumUsers()
    const entry = data[id]
    if (!entry) return false
    if (entry.permanent) return true
    if (entry.expiresAt && Date.now() < entry.expiresAt) return true
    return false
}

// ================= RICH MESSAGE HELPERS =================

async function sendRichMessage(chatId, html, replyMarkup = null) {
    const payload = { chat_id: chatId, rich_message: { html } }
    if (replyMarkup) payload.reply_markup = replyMarkup
    const response = await axios.post(
        `https://api.telegram.org/bot${TOKEN}/sendRichMessage`,
        payload,
        { timeout: 20000 }
    )
    return response.data.result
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
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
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

bot.onText(/^\/start$/, async (msg) => {
    const chatId = msg.chat.id
    const telegramId = msg.from.id

    if (String(telegramId) === String(config.OWNER_ID)) {
        await sendAdminMenu(chatId)
    } else {
        await sendUserMenu(chatId)
    }
})

// ================= ADMIN MENU =================

async function sendAdminMenu(chatId) {
    const infoTable = richTableHtml('', [
        ['<tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ', 'ɪɴғᴏ'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴅᴇᴠ', 'ᴅᴀᴅᴅʏ ꜱʜʏ.'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴠᴇʀsɪᴏɴ', 'v1.0.0'],
        ['<tg-emoji emoji-id="5258260149037965799">💼</tg-emoji> ʜᴏsᴛ', 'Heroku']
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ — ᴀᴅᴍɪɴ</b></h2></blockquote>`,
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
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ', 'ɪɴғᴏ'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴅᴇᴠ', 'ᴅᴀᴅᴅʏ ꜱʜʏ'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴠᴇʀsɪᴏɴ', 'v1.0.0'],
        ['<tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴛʏᴘᴇ', 'ᴛᴇʟᴇ x ᴡᴀ']
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5258134813302332906">📦</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ</b></h2></blockquote>`,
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

    const bankTable = richTableHtml('<tg-emoji emoji-id="5238132025323444613">🏦</tg-emoji> ᴘᴀʏ ᴠɪᴀ ʙᴀɴᴋ', [
        ['Plan', 'Price'],
        ['<tg-emoji emoji-id="5258105663359294787">🗓</tg-emoji> 1 Month Access', `<b>₦${PREMIUM_BANK_PRICES.monthly.toLocaleString()}</b>`],
        ['<tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> Permanent', `<b>₦${PREMIUM_BANK_PRICES.permanent.toLocaleString()}</b>`]
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴘʀᴇᴍɪᴜᴍ ᴀᴄᴄᴇss</b></h2></blockquote>`,
        `<blockquote><p><b><tg-emoji emoji-id="5258362429389152256">✋</tg-emoji> ᴜɴʟᴏᴄᴋ ᴜɴʟɪᴍɪᴛᴇᴅ ᴀᴄᴄᴇss ᴛᴏ ᴄᴏᴅᴇᴅ ʙᴜɢ.</b></p></blockquote>`,
        `<hr/>`,
        `<blockquote>${starsTable}</blockquote>`,
        `<hr/>`,
        `<blockquote>${bankTable}</blockquote>`,
        `<hr/>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ꜱᴇʟᴇᴄᴛ ᴀ ᴘᴀʏᴍᴇɴᴛ ᴍᴇᴛʜᴏᴅ ʙᴇʟᴏᴡ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "⭐ ᴘᴀʏ ᴠɪᴀ ꜱᴛᴀʀꜱ", style: "primary", callback_data: "premium_stars" }],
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
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ — ᴘʀᴇᴍɪᴜᴍ</footer></blockquote>`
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
    const table = richTableHtml('<tg-emoji emoji-id="5238132025323444613">🏦</tg-emoji> ʙᴀɴᴋ ᴘʀɪᴄᴇꜱ', [
        ['Plan', 'Price'],
        ['<tg-emoji emoji-id="5258105663359294787">🗓</tg-emoji> 1 Month Access', `<b>₦${PREMIUM_BANK_PRICES.monthly.toLocaleString()}</b>`],
        ['<tg-emoji emoji-id="5258362837411045098">👤</tg-emoji> Permanent', `<b>₦${PREMIUM_BANK_PRICES.permanent.toLocaleString()}</b>`]
    ])

    const html = [
        `<img src="${menuPhoto}"/>`,
        `<blockquote><h2><b><tg-emoji emoji-id="5238132025323444613">🏦</tg-emoji> ᴘᴀʏ ᴠɪᴀ ʙᴀɴᴋ</b></h2></blockquote>`,
        `<hr/>`,
        `<blockquote>${table}</blockquote>`,
        `<hr/>`,
        `<blockquote><ul>` +
            `<li>ᴅᴍ <a href="https://t.me/${PREMIUM_CONTACT}">@${PREMIUM_CONTACT}</a> ꜰᴏʀ ʙᴀɴᴋ ᴅᴇᴛᴀɪʟꜱ</li>` +
            `<li>ᴛʀᴀɴꜱꜰᴇʀ ᴛʜᴇ ᴇxᴀᴄᴛ ᴀᴍᴏᴜɴᴛ ꜰᴏʀ ʏᴏᴜʀ ᴘʟᴀɴ</li>` +
            `<li>ᴛᴀᴋᴇ ᴀ ꜱᴄʀᴇᴇɴꜱʜᴏᴛ ᴏꜰ ᴛʜᴇ ᴛʀᴀɴꜱꜰᴇʀ</li>` +
            `<li>ꜱᴇɴᴅ ᴛʜᴇ ꜱᴄʀᴇᴇɴꜱʜᴏᴛ ᴛᴏ <a href="https://t.me/${PREMIUM_CONTACT}">@${PREMIUM_CONTACT}</a></li>` +
            `<li>ɪɴᴄʟᴜᴅᴇ ʏᴏᴜʀ ᴛᴇʟᴇɢʀᴀᴍ ɪᴅ: <code>${escapeHtml(telegramId)}</code></li>` +
        `</ul></blockquote>`,
        `<hr/>`,
        `<blockquote><p><tg-emoji emoji-id="5258057130228849960">✅</tg-emoji> <b>ʏᴏᴜʀ ᴀᴄᴄᴇꜱꜱ ᴡɪʟʟ ʙᴇ ᴀᴄᴛɪᴠᴀᴛᴇᴅ ᴡɪᴛʜɪɴ ᴀ ꜰᴇᴡ ᴍɪɴᴜᴛᴇꜱ.</b></p></blockquote>`,
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ — ᴘʀᴇᴍɪᴜᴍ</footer></blockquote>`
    ].join('')

    const keyboard = {
        inline_keyboard: [
            [{ text: "💬 ᴅᴍ ꜰᴏʀ ᴀᴄᴄᴏᴜɴᴛ", style: "success", url: `https://t.me/${PREMIUM_CONTACT}` }],
            [
                { text: "⬅ ᴏᴛʜᴇʀ ᴍᴇᴛʜᴏᴅꜱ", style: "primary", callback_data: "premium_menu" },
                { text: "🏠 ᴍᴀɪɴ ᴍᴇɴᴜ", style: "primary", callback_data: "user_menu" }
            ]
        ]
    }

    await replaceWithRich(chatId, html, keyboard)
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
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ ʜᴀs ʙᴇᴇɴ ᴀᴄᴛɪᴠᴇ ғᴏʀ ${getSystemUptime()}</footer></blockquote>`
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
        "ᴄᴏᴅᴇᴅ ʙᴜɢ ᴛᴇᴀᴍ",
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
        `<blockquote><h2><b><tg-emoji emoji-id="5257965174979042426">📝</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ ʙᴏᴛ</b></h2></blockquote>`,
        `<hr/>`,
        `<blockquote><p><b><tg-emoji emoji-id="5258258882022612173">⏲</tg-emoji> ʟᴏᴀᴅɪɴɢ ᴄᴏᴅᴇᴅ ʙᴜɢ ʙᴏᴛ...</b></p></blockquote>`,
        `<blockquote><footer><tg-emoji emoji-id="5258258882022612173">⏲</tg-emoji> ᴘʟᴇᴀꜱᴇ ᴡᴀɪᴛ</footer></blockquote>`
    ].join('')

    await replaceWithRichText(chatId, loadingHtml, null)
    await new Promise(r => setTimeout(r, 1500))

    if (!isPremiumUser(telegramId)) {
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
            `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ — ᴘʀᴇᴍɪᴜᴍ ɢᴀᴛᴇᴅ</footer></blockquote>`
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
        `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ</footer></blockquote>`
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

// ================= CALLBACK HANDLER =================

bot.on("callback_query", async (callbackQuery) => {
    const chatId = callbackQuery.message.chat.id
    const messageId = callbackQuery.message.message_id
    const telegramId = callbackQuery.from.id
    const data = callbackQuery.data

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
        case "premium_stars": return sendPremiumStars(chatId, telegramId)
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
                    `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ</footer></blockquote>`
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
                `<blockquote><footer><tg-emoji emoji-id="5280962371207077415">💎</tg-emoji> ᴄᴏᴅᴇᴅ ʙᴜɢ</footer></blockquote>`
            ].join('')

            const keyboard = {
                inline_keyboard: [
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

console.log(chalk.bgBlack.magenta.bold(` ᴄᴏᴅᴇᴅ ʙᴜɢ
[ꜰʀᴇᴇ ᴍᴏᴅᴇ ᴀᴄᴛɪᴠᴇ — ɴᴏ ᴘʀᴇᴍɪᴜᴍ ʀᴇǫᴜɪʀᴇᴅ]`))

module.exports = { bot, config, SESSIONS_ROOT, ITEMS_PER_PAGE }