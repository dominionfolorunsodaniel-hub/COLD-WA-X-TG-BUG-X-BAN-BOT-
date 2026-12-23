// UPGRADE4
// ⛧ DEMON CORE BUGHUB — categories, tiers, cooldowns ⛧
const fs = require('fs');
const path = require('path');

const TIER_FILE = path.join(__dirname, 'premium-users.json');
const COOLDOWN_FILE = path.join(__dirname, 'cooldowns.json');

const TIER_COOLDOWN = {
  free:     20 * 60 * 1000,
  pro:      15 * 60 * 1000,
  elite:    10 * 60 * 1000,
  reseller:  5 * 60 * 1000,
  god:       5 * 60 * 1000
};

const CATEGORIES = {
  'android-bug': { title: '☠ ANDROID BUGS ☠', emoji: '☠' },
  'ios-bug':     { title: '☠ IOS BUGS ☠', emoji: '☠' },
  'group-bug':   { title: '☠ GROUP BUGS ☠', emoji: '☠' },
  'cross-bug':   { title: '⛧ CROSS-PLATFORM ⛧', emoji: '⛧' }
};

const BUGS = {
  // ─── ANDROID (7) ───
  'android-bomb':       { cat: 'android-bug', min: 'free',  desc: 'Android mega bomb (5 payloads)' },
  'android-ghost':      { cat: 'android-bug', min: 'free',  desc: 'Android ghost (3 payloads)' },
  'android-ghosttext':  { cat: 'android-bug', min: 'pro',   desc: 'Android ghosttext + sticker' },
  'blank-crash':        { cat: 'android-bug', min: 'free',  desc: 'Blank crash + freeze + sticker' },
  'blank-freeze':       { cat: 'android-bug', min: 'free',  desc: 'Blank freeze + media' },
  'blank-list':         { cat: 'android-bug', min: 'pro',   desc: 'Blank list + triple list' },
  'android-perma':      { cat: 'android-bug', min: 'god',   desc: 'PERMANENT ANDROID — GOD ONLY' },

  // ─── IOS (7) ───
  'ios-crash':          { cat: 'ios-bug', min: 'elite', desc: 'iOS crash (3 payloads)' },
  'ios-delay':          { cat: 'ios-bug', min: 'elite', desc: 'iOS delay (3 payloads)' },
  'ios-freeze':         { cat: 'ios-bug', min: 'elite', desc: 'iOS freeze (3 payloads)' },
  'ios-hollow':         { cat: 'ios-bug', min: 'elite', desc: 'iOS hollow (3 payloads)' },
  'ios-poll':           { cat: 'ios-bug', min: 'elite', desc: 'iOS poll (3 payloads)' },
  'ios-vanish':         { cat: 'ios-bug', min: 'elite', desc: 'iOS vanish (3 payloads)' },
  'ios-perma':          { cat: 'ios-bug', min: 'god',   desc: 'PERMANENT IOS — GOD ONLY' },

  // ─── GROUP (5) ───
  'group-hijack':       { cat: 'group-bug', min: 'god',   desc: 'Group hijack + steal (4 payloads)' },
  'group-haunt':        { cat: 'group-bug', min: 'god',   desc: 'Group haunt (3 payloads)' },
  'group-lock':         { cat: 'group-bug', min: 'elite', desc: 'Group lock + target lock' },
  'group-crash':        { cat: 'group-bug', min: 'god',   desc: 'Group crash + channel crash' },
  'group-perma':        { cat: 'group-bug', min: 'god',   desc: 'PERMANENT GROUP — GOD ONLY' },

  // ─── CROSS (8) ───
  'sticker-bomb':       { cat: 'cross-bug', min: 'pro',   desc: 'Sticker bomb (3 variants)' },
  'null-bomb':          { cat: 'cross-bug', min: 'elite', desc: 'Null + button (2 payloads)' },
  'carousel':           { cat: 'cross-bug', min: 'pro',   desc: 'Carousel broadcast + quoted' },
  'call-bomb':          { cat: 'cross-bug', min: 'pro',   desc: 'Call bomb (4 payloads)' },
  'dual-strike':        { cat: 'cross-bug', min: 'elite', desc: 'Dual media + proto + sticker + radiation + storm (5)' },
  'triple-blast':       { cat: 'cross-bug', min: 'elite', desc: 'Proto 5+6+7 blast' },
  'mega':               { cat: 'cross-bug', min: 'god',   desc: 'Mega + apocalypse + ultra + combo (4)' },
  'armageddon':         { cat: 'cross-bug', min: 'god',   desc: 'Armageddon + all chains' },
  'poll-bomb':      { cat: 'cross-bug', min: 'pro',   desc: 'Malformed poll — renderer crash' },
  'album-bomb':     { cat: 'cross-bug', min: 'elite', desc: 'Concurrent corrupted image album' },
  'edit-storm':     { cat: 'cross-bug', min: 'elite', desc: 'Rapid edit storm' },
  'location-trap':  { cat: 'cross-bug', min: 'pro',   desc: 'Malformed live location trap' }
};

const TIER_ORDER = { free: 0, pro: 1, elite: 2, reseller: 3, god: 4 };

const PERMANENT_TIERS = ['reseller', 'god'];
const RUNTIME_MS_BY_TIER = {
  free:     5 * 60 * 1000,
  pro:      15 * 60 * 1000,
  elite:    60 * 60 * 1000,
  reseller: Infinity,
  god:      Infinity
};

function getMaxRuntimeMs(tier) {
  if (PERMANENT_TIERS.includes(tier)) return Infinity;
  return RUNTIME_MS_BY_TIER[tier] || RUNTIME_MS_BY_TIER.free;
}

function loadPremium() {
  // premium.json is object { userId: { plan, tier, expiresAt } }
  try {
    const prem = JSON.parse(fs.readFileSync(path.join(__dirname, 'premium.json'), 'utf8')) || {}
    return { users: prem }
  } catch { return { users: {} } }
}
function loadCooldowns() {
  try { return JSON.parse(fs.readFileSync(COOLDOWN_FILE, 'utf8')); } catch { return {}; }
}
function saveCooldowns(c) {
  try { fs.writeFileSync(COOLDOWN_FILE, JSON.stringify(c, null, 2)); } catch {}
}

function getUserTier(userId) {
  const id = String(userId).replace(/@.*$/, '');
  const digits = id.replace(/\D/g, '');
  // owner / sudo = god tier always
  try {
    if (process.env.OWNER_ID && digits === String(process.env.OWNER_ID).replace(/\D/g, '')) return 'god';
  } catch {}
  try {
    const own = JSON.parse(fs.readFileSync(path.join(__dirname, 'owner.json'), 'utf8')) || [];
    if (Array.isArray(own) && own.some(o => String(o).replace(/\D/g, '') === digits)) return 'god';
  } catch {}
  try {
    const sd = JSON.parse(fs.readFileSync(path.join(__dirname, 'sudo.json'), 'utf8')) || [];
    if (Array.isArray(sd) && sd.some(s => String(s).replace(/\D/g, '') === digits)) return 'god';
  } catch {}
  // premium.json lookup
  const p = loadPremium();
  const u = p.users && (p.users[id] || p.users[digits] || p.users[String(userId)]);
  if (!u) return 'free';
  const now = Date.now();
  if (u.expiresAt && now > u.expiresAt) return 'free';
  if (u.tier) return u.tier;
  const planMap = { permanent: 'god', god: 'god', reseller: 'reseller', elite: 'elite', pro: 'pro', free: 'free' };
  return planMap[String(u.plan || '').toLowerCase()] || 'free';
}

function canUseBug(userId, bugName) {
  const bug = BUGS[bugName];
  if (!bug) return { ok: false, reason: 'Unknown bug' };
  const tier = getUserTier(userId);
  if (TIER_ORDER[tier] < TIER_ORDER[bug.min]) {
    return { ok: false, reason: `🔒 ${bugName} requires ${bug.min.toUpperCase()} tier (you: ${tier.toUpperCase()})` };
  }
    try {
    const _dc = { free: 3, pro: 15, elite: 60, reseller: Infinity, god: Infinity }[tier] || 3;
    if (isFinite(_dc)) {
      const _dd = JSON.parse(fs.readFileSync(path.join(__dirname, 'user-daily.json'), 'utf8')) || {};
      const _did = String(userId).replace(/@.*$/, '');
      const _today = new Date().toISOString().slice(0, 10);
      const _e = _dd[_did] || { day: _today, count: 0 };
      const _used = _e.day === _today ? _e.count : 0;
      if (_used >= _dc) return { ok: false, reason: '⛔ daily cap (' + _used + '/' + _dc + ') — .upgrade' };
    }
  } catch (e) { console.error('[daily check]', e.message); }
  const cooldowns = loadCooldowns();
  const last = cooldowns[String(userId)] || 0;
  const wait = TIER_COOLDOWN[tier];
  const remaining = (last + wait) - Date.now();
  if (remaining > 0) {
    const mins = Math.ceil(remaining / 60000);
    return { ok: false, reason: `⏱ Cooldown: ${mins} min left (${tier} tier = ${wait/60000}m)` };
  }
  return { ok: true, tier };
}

function markFired(userId) {
  const c = loadCooldowns();
  c[String(userId)] = Date.now();
  saveCooldowns(c);
  try {
    const _dp = path.join(__dirname, 'user-daily.json');
    let _dd = {};
    try { _dd = JSON.parse(fs.readFileSync(_dp, 'utf8')) || {}; } catch {}
    const _did = String(userId).replace(/@.*$/, '');
    const _today = new Date().toISOString().slice(0, 10);
    const _e = _dd[_did] || { day: _today, count: 0 };
    if (_e.day !== _today) { _e.day = _today; _e.count = 0; }
    _e.count += 1;
    _dd[_did] = _e;
    fs.writeFileSync(_dp, JSON.stringify(_dd, null, 2));
  } catch (e) { console.error('[daily bump]', e.message); }

}

function renderMenu(catKey, userId) {
  const cat = CATEGORIES[catKey];
  if (!cat) return '✞ Unknown category — the void rejects your call';
  const tier = getUserTier(userId);
  const lines = [
    '⛧══════════════════════════════⛧',
    `  ${cat.emoji} ${cat.title}`,
    '⛧══════════════════════════════⛧',
    '',
    `☠ Tier: ${tier.toUpperCase()}`,
    '✞━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━✞'
  ];
  const bugs = Object.entries(BUGS).filter(([, b]) => b.cat === catKey);
  for (const [name, bug] of bugs) {
    const locked = TIER_ORDER[tier] < TIER_ORDER[bug.min];
    const mark = locked ? '🔒' : '☠';
    const tag = locked ? ` [${bug.min.toUpperCase()}]` : '';
    lines.push(`${mark} .${name}${tag}`);
    lines.push(`   ⛧ ${bug.desc}`);
  }
  lines.push('✞━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━✞');
  lines.push('');
  lines.push('⏱ 𝔉𝔯𝔢𝔢 20m · 𝔓𝔯𝔬 15m · 𝔈𝔩𝔦𝔱𝔢 10m · 𝔊𝔬𝔡 5m');
  lines.push('⛧══════════════════════════════⛧');
  return lines.join('\n');
}

function renderCategoryMenu(userId) {
  const tier = getUserTier(userId);
  const tierIcon = tier === 'god' ? '☠' : tier === 'elite' ? '✞' : tier === 'pro' ? '⛧' : '⚝';
  return [
    '⛧══════════════════════════════⛧',
    '  ⛥  𝐃 𝐄 𝐌 𝐎 𝐍 𝐂 𝐎 𝐑 𝐄  ⛥',
    '⛧══════════════════════════════⛧',
    '',
    `☠ 𝚈𝙾𝚄𝚁 𝚃𝙸𝙴𝚁: ${tierIcon} ${tier.toUpperCase()}`,
    '',
    '╔══════════════════════════════╗',
    '║  ☠  𝕮𝖆𝖙𝖊𝖌𝖔𝖗𝖎𝖊𝖘              ║',
    '╚══════════════════════════════╝',
    '  ⛧ .android-bug   ⟶ Android (15)',
    '  ⛧ .ios-bug       ⟶ iOS (11)',
    '  ⛧ .group-bug     ⟶ Group ops (12)',
    '  ⛧ .cross-bug     ⟶ Cross-platform (20)',
    '',
    '╔══════════════════════════════╗',
    '║  ⏱  𝕮𝖔𝖔𝖑𝖉𝖔𝖜𝖓                  ║',
    '╚══════════════════════════════╝',
    '  ⚝ Free  → 20 min',
    '  ⛧ Pro   → 15 min',
    '  ✞ Elite → 10 min',
    '  ☠ God   →  5 min',
    '',
    '⛧ Send .demon <name> <number>',
    '⛧ Send .chain <name> <number>',
    '',
    '  「 𝔘𝔭𝔤𝔯𝔞𝔡𝔢 → @COLDFX26 」',
    '⛧══════════════════════════════⛧'
  ].join('\n');
}

module.exports = {
  CATEGORIES, BUGS, TIER_COOLDOWN, TIER_ORDER,
  getUserTier, canUseBug, markFired,
  renderMenu, renderCategoryMenu,
  getMaxRuntimeMs, PERMANENT_TIERS
};

// ─── Demon + chain aliases ───
Object.assign(module.exports.BUGS, {
  'sticker-bomb':      { cat: 'cross-bug', min: 'elite', desc: 'Universal sticker bomb' },
  'apocalypse':        { cat: 'cross-bug', min: 'god',   desc: '6 heavy payloads' },
  'interactive-storm': { cat: 'cross-bug', min: 'elite', desc: '5 interactive payloads' },
  'radiation':         { cat: 'cross-bug', min: 'elite', desc: '4 Radiation payloads' },
  'ultra-stack':       { cat: 'cross-bug', min: 'god',   desc: '10 payloads' },
  'chain-delay':       { cat: 'cross-bug', min: 'god',   desc: 'Delay chain' },
  'chain-invis':       { cat: 'cross-bug', min: 'god',   desc: 'Invis chain' },
  'chain-blank':       { cat: 'cross-bug', min: 'god',   desc: 'Blank chain' },
  'chain-fc':          { cat: 'cross-bug', min: 'god',   desc: 'FC chain' },
  'chain-media':       { cat: 'cross-bug', min: 'god',   desc: 'Media chain' },
  'chain-carousel':    { cat: 'cross-bug', min: 'god',   desc: 'Carousel chain' },
  'chain-ios':         { cat: 'cross-bug', min: 'god',   desc: 'iOS chain' },
  'chain-group':       { cat: 'cross-bug', min: 'god',   desc: 'Group chain' },
  'chain-armageddon':  { cat: 'cross-bug', min: 'god',   desc: 'Armageddon chain' }
});
