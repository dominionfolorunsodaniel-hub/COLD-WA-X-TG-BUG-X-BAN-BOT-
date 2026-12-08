const fs = require('fs');
const { execSync } = require('child_process');

// =====================================================
// PATCH A: telegram bot.js
// =====================================================
{
  const path = './telegram bot.js';
  let src = fs.readFileSync(path, 'utf8');
  fs.writeFileSync(path + '.pre-v4', src);
  console.log('✅ backup: "telegram bot.js".pre-v4');

  // A1: Remove any old approval blocks (both variants)
  let removed = 0;
  for (const marker of [
    '// ================= OWNER-ONLY PREMIUM APPROVAL (auto-added) =================',
    '// ================= OWNER-ONLY PREMIUM APPROVAL ================='
  ]) {
    let idx = src.indexOf(marker);
    while (idx !== -1) {
      const after = src.slice(idx + marker.length);
      const end = after.match(/\n\/\/ ={10,}\n/);
      if (!end) break;
      src = src.slice(0, idx) + src.slice(idx + marker.length + end.index + end[0].length);
      removed++;
      idx = src.indexOf(marker);
    }
  }
  console.log('✅ removed ' + removed + ' old approval block(s)');

  // A2: Fix isPremiumUser() using brace-matching
  const lines = src.split('\n');
  let start = -1;
  for (let i = 0; i < lines.length; i++) { if (/function\s+isPremiumUser\s*\(/.test(lines[i])) { start = i; break; } }
  if (start === -1) { console.error('❌ isPremiumUser not found'); process.exit(1); }

  let depth = 0, endLine = -1, started = false;
  for (let i = start; i < lines.length; i++) {
    for (const ch of lines[i]) {
      if (ch === '{') { depth++; started = true; }
      else if (ch === '}') depth--;
      if (started && depth === 0) { endLine = i; break; }
    }
    if (endLine !== -1) break;
  }
  if (endLine === -1) { console.error('❌ isPremiumUser end not found'); process.exit(1); }

  const fixed = `function isPremiumUser(userId) {
    const data = getPremiumUsers();
    const idStr = String(userId);
    if (Array.isArray(data)) return data.some(x => String(x) === idStr);
    if (typeof data === 'object' && data !== null) return Object.keys(data).some(k => String(k) === idStr);
    return false;
}`;
  lines.splice(start, endLine - start + 1, fixed);
  src = lines.join('\n');
  console.log('✅ isPremiumUser() fixed (type-normalized)');

  // A3: Append new approval block at end
  const block = `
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
  const rec = plan === 'monthly' ? { plan: 'monthly', addedAt: now, expiresAt: now + __MONTH_MS } : { plan: 'permanent', addedAt: now, expiresAt: null };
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

async function __resolveTarget(identifier) {
  if (!identifier) return null;
  if (/^\\d+$/.test(identifier)) return String(identifier);
  const uname = String(identifier).replace(/^@/, '').toLowerCase();
  if (global.__tgUserCache[uname]) return String(global.__tgUserCache[uname]);
  try { const chat = await bot.getChat('@' + uname); if (chat?.id) { global.__tgUserCache[uname] = chat.id; return String(chat.id); } } catch(e) {}
  return null;
}

bot.onText(/^\\/approve(?:\\s+(@?\\S+))?(?:\\s+(monthly|permanent))?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.');
  let identifier = match[1];
  const plan = match[2] || 'monthly';
  if (!identifier) return bot.sendMessage(chatId, 'Usage: /approve <id or @username> [monthly|permanent]');
  if (['monthly', 'permanent'].includes(identifier.toLowerCase())) return bot.sendMessage(chatId, '❌ Put user first. Usage: /approve <id|@username> [monthly|permanent]');
  const id = await __resolveTarget(identifier);
  if (!id) return bot.sendMessage(chatId, \`❌ Could not find "\${identifier}". They must message the bot once, or use numeric ID.\`);
  try {
    const rec = __addPremium(id, plan);
    const exp = rec.expiresAt ? new Date(rec.expiresAt).toDateString() : 'never';
    await bot.sendMessage(chatId, \`✅ Premium granted\\n👤 ID: \${id}\\n📋 Plan: \${rec.plan}\\n📅 Expires: \${exp}\`);
  } catch(e) { await bot.sendMessage(chatId, \`❌ \${e.message}\`); }
});

bot.onText(/^\\/revoke(?:\\s+(@?\\S+))?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.');
  if (!match[1]) return bot.sendMessage(chatId, 'Usage: /revoke <id or @username>');
  const id = await __resolveTarget(match[1]);
  if (!id) return bot.sendMessage(chatId, \`❌ Could not find "\${match[1]}".\`);
  try { __removePremium(id); await bot.sendMessage(chatId, \`✅ Premium revoked from \${id}\`); }
  catch(e) { await bot.sendMessage(chatId, \`❌ \${e.message}\`); }
});

bot.onText(/^\\/premiumlist$/, async (msg) => {
  const chatId = msg.chat.id;
  if (!__isOwner(msg.from.id)) return bot.sendMessage(chatId, '❌ Owner only.');
  const premium = __readPremium();
  const now = Date.now();
  const active = [], expired = [];
  for (const [id, rec] of Object.entries(premium)) {
    const exp = rec.expiresAt ? new Date(rec.expiresAt).toDateString() : 'never';
    const line = \`• \${id} — \${rec.plan} — expires \${exp}\`;
    if (rec.expiresAt && now > rec.expiresAt) expired.push(line); else active.push(line);
  }
  let text = '💎 *Active premium users:*\\n' + (active.length ? active.join('\\n') : 'None');
  if (expired.length) text += '\\n\\n⌛ *Expired:*\\n' + expired.join('\\n');
  await bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
});

bot.onText(/^\\/prune$/, async (msg) => {
  if (!__isOwner(msg.from.id)) return bot.sendMessage(msg.chat.id, '❌ Owner only.');
  const active = __syncPremiumUsers();
  await bot.sendMessage(msg.chat.id, \`✅ Synced. \${active.length} active premium users.\`);
});

setInterval(() => { try { __syncPremiumUsers(); } catch(e) {} }, 60 * 60 * 1000);
// =====================================================================

`;
  if (!src.endsWith('\n')) src += '\n';
  src += block;
  fs.writeFileSync(path, src);
  try { execSync('node --check "telegram bot.js"', { stdio: 'pipe' }); console.log('✅ telegram bot.js patched — syntax OK'); }
  catch (e) { fs.writeFileSync(path, fs.readFileSync(path + '.pre-v4')); console.error('❌ telegram syntax err, rolled back'); console.error(e.stderr.toString()); process.exit(1); }
}

// =====================================================
// PATCH B: rentbot.js (expiry filter + type safety)
// =====================================================
{
  const path = './rentbot.js';
  let src = fs.readFileSync(path, 'utf8');
  fs.writeFileSync(path + '.pre-v4', src);
  console.log('✅ backup: rentbot.js.pre-v4');

  const oldFn = /function getPremiumUsers\(\)\s*\{[\s\S]*?\n\}\n/;
  const newFn = `function getPremiumUsers() {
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
`;
  if (oldFn.test(src)) { src = src.replace(oldFn, newFn); console.log('✅ rentbot getPremiumUsers updated'); }
  else { console.log('⚠️ rentbot getPremiumUsers pattern not matched'); }

  src = src.replace(/premiumUsers\.includes\(telegramId\)/g, 'premiumUsers.some(x => String(x) === String(telegramId))');
  src = src.replace(/Object\.keys\(premiumUsers\)\.includes\(telegramId\.toString\(\)\)/g, 'Object.keys(premiumUsers).some(k => String(k) === String(telegramId))');
  console.log('✅ rentbot type-safe comparison applied');

  fs.writeFileSync(path, src);
  try { execSync('node --check rentbot.js', { stdio: 'pipe' }); console.log('✅ rentbot.js patched — syntax OK'); }
  catch (e) { fs.writeFileSync(path, fs.readFileSync(path + '.pre-v4')); console.error('❌ rentbot syntax err, rolled back'); process.exit(1); }
}

console.log('');
console.log('🎉 DONE — restart:');
console.log('   pkill -f "node index.js"; sleep 2');
console.log('   node index.js 2>&1 | tee bot.log');
