// Render keepalive health server
const _http = require('http');
const _PORT = process.env.PORT || 3000;
_http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('ok');
}).listen(_PORT, () => console.log('[health] listening on', _PORT));
//¿????¿?? 80% CODED BY DANIEL 

// ============================
// 📦 IMPORTS
// ============================
const dns = require('dns')
dns.setDefaultResultOrder('ipv4first')

require('./rentbot')
require('./sync').start()
const fs = require('fs-extra')
const path = require('path')
const chalk = require('chalk')
const figlet = require('figlet')
const pino = require('pino')
const { 
    default: makeWASocket, 
    useMultiFileAuthState, 
    DisconnectReason 
} = require('@whiskeysockets/baileys')

const { SESSIONS_ROOT } = require('./telegram bot.js')
// ============================
// 📁 ENSURE SESSIONS ROOT
// ============================

fs.ensureDirSync(SESSIONS_ROOT)

// ============================
// 🎨 STARTUP BANNER
// ============================

figlet('demon', (err, data) => {
    if (err) console.log(chalk.red('Figlet error'))
    else {
        console.log(chalk.red(data))
        console.log(chalk.cyan('DEMON CORE is active and weaving....\n'))
        console.log(chalk.red(` Sessions Root: ${SESSIONS_ROOT}`))
    }
})

// ============================
// 🛠️ PROCESS HANDLERS
// ============================

process.on('unhandledRejection', reason => {
    console.log(chalk.red('🚨 Unhandled Rejection:'), reason)
})

process.on('uncaughtException', error => {
    console.log(chalk.red('🚨 Uncaught Exception:'), error)
})
