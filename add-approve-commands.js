const fs = require('fs');
const { execSync } = require('child_process');
const path = './telegram bot.js';
let src = fs.readFileSync(path, 'utf8');
fs.writeFileSync(path + '.pre-approve', src);
console.log('✅ backup: "telegram bot.js".pre-approve');

// Find safe insertion point: BEFORE bot.launch() if it exists, else after last onText
let insertAt;
const launchIdx = src.indexOf('bot.launch(');
if (launchIdx !== -1) {
  insertAt = src.lastIndexOf('\n', launchIdx) + 1;
  console.log('✅ inserting before bot.launch() at line', (src.slice(0, launchIdx).match(/\n/g)||[]).length + 1);
} else {
  const lastOnText = src.lastIndexOf('bot.onText(');
  if (lastOnText === -1) { console.error('❌ no bot.onText found'); process.exit(1); }
  const afterIdx = src.indexOf('\n\n', lastOnText);
  insertAt = afterIdx === -1 ? src.length : afterIdx + 2;
  console.log('✅ inserting after last onText handler');
}

const block = `
// ================= OWNER-ONLY PREMIUM APPROVAL (auto-added) =================
const __OWNER = "8638513243";
const __PREMIUM_FILE = require('path').join(__dirname, 'premium.json');
const __PREMIUM_USERS_FILE = require('path').join(__dirname, 'premium-users.json');

function __isOwner(id) { return String(id) === __OWNER; }
function __readJson(p, def) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch(e) { return def; }
}
function __writeJson(p, data) { fs.writeFileSync(p, JSON.stringify(data, null, 2)); }

function __addPremium(id) {
  let p = __readJson(__PREMIUM_FILE, {});
  if (Array.isArray(p)) { if (!p.includes(id)) p.push(id); }
  else { p[id] = true; }
  __writeJson(__PREMIUM_FILE, p);
  let pu = __readJson(__PREMIUM_USERS_FILE, []);
  if (!Array.isArray(pu)) pu = Object.keys(pu);
  if (!pu.includes(id)) pu.push(id);
  __writeJson(__PREMIUM_USERS_FILE, pu);
}

function __removePremium(id) {
  let p = __readJson(__PREMIUM_FILE, {});
  if (Array.isArray(p)) p = p.filter(x => String(x) !== String(id));
  else delete p[id];
  __writeJson(__PREMIUM_FILE, p);
  let pu = __readJson(__PREMIUM_USERS_FILE, []);
  if (!Array.isArray(pu)) pu = Object.keys(pu);
  pu = pu.filter(x => String(x) !== String(id));
  __writeJson(__PREMIUM_USERS_FILE, pu);
}

bot.onText(/^\\/approve(?:\\s+(\\d+))?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.');
  const id = match[1];
  if (!id) return bot.sendMessage(chatId, 'Usage: /approve <telegram_id>');
  try {
    __addPremium(id);
    await bot.sendMessage(chatId, \`✅ Premium granted to \${id}\`);
  } catch(e) { await bot.sendMessage(chatId, \`❌ \${e.message}\`); }
});

bot.onText(/^\\/revoke(?:\\s+(\\d+))?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.');
  const id = match[1];
  if (!id) return bot.sendMessage(chatId, 'Usage: /revoke <telegram_id>');
  try {
    __removePremium(id);
    await bot.sendMessage(chatId, \`✅ Premium revoked from \${id}\`);
  } catch(e) { await bot.sendMessage(chatId, \`❌ \${e.message}\`); }
});

bot.onText(/^\\/premiumlist$/, async (msg) => {
  const chatId = msg.chat.id;
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.');
  const p = __readJson(__PREMIUM_FILE, {});
  const ids = Array.isArray(p) ? p : Object.keys(p);
  await bot.sendMessage(chatId, ids.length ? '💎 Premium users:\\n' + ids.map(i => '• ' + i).join('\\n') : 'No premium users yet.');
});
// ============================================================================

`;

if (src.includes('OWNER-ONLY PREMIUM APPROVAL (auto-added)')) {
  console.log('ℹ️ approval commands already present — nothing to do');
} else {
  src = src.slice(0, insertAt) + block + src.slice(insertAt);
  fs.writeFileSync(path, src);
  try {
    execSync('node --check "telegram bot.js"', { stdio: 'pipe' });
    console.log('✅ /approve, /revoke, /premiumlist added — syntax OK');
    console.log('   rollback: cp "telegram bot.js".pre-approve "telegram bot.js"');
  } catch (e) {
    fs.writeFileSync(path, fs.readFileSync(path + '.pre-approve'));
    console.error('❌ syntax error, rolled back');
    console.error(e.stderr.toString());
    process.exit(1);
  }
}
