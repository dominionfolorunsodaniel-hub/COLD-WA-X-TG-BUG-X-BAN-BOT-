#!/bin/bash
set -e
cd "$(dirname "$0")"
echo "⛧ DEMON CORE — fix + rebrand + theme"

# ─────── 1. TDZ fix in demon-payloads.js ───────
node << 'NODE_EOF'
const fs = require('fs');
let s = fs.readFileSync('demon-payloads.js', 'utf8');

const re = /[ \t]*\/\/ ═══ UPGRADE3: dead alias fixes[\s\S]*?PAYLOAD_ALIASES\["demon\.banishment"\][^\n]*\n/;
const m = s.match(re);

if (m) {
  const block = m[0];
  s = s.replace(block, '');
  const lastShim = s.lastIndexOf('PAYLOAD_ALIASES["demon.group-lock"]');
  if (lastShim !== -1) {
    const lineEnd = s.indexOf('\n', lastShim);
    s = s.substring(0, lineEnd + 1) + '\n' + block + s.substring(lineEnd + 1);
    console.log('✓ TDZ fixed — extras moved after const PAYLOAD_ALIASES');
  } else {
    console.log('⚠ anchor not found — extras removed but not re-inserted');
  }
} else {
  console.log('✓ TDZ already fixed or extras not present');
}
fs.writeFileSync('demon-payloads.js', s);
NODE_EOF

# ─────── 2. Rebrand to DEMON CORE ───────
node << 'NODE_EOF'
const fs = require('fs');

try {
  const p = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  p.name = 'demon-core';
  p.description = '⛧ DEMON CORE — bug engine ⛧';
  fs.writeFileSync('package.json', JSON.stringify(p, null, 2));
  console.log('✓ package.json → demon-core');
} catch (e) { console.log('package.json:', e.message); }

const files = fs.readdirSync('.').filter(f =>
  f.endsWith('.js') && !f.startsWith('.') && !f.includes('.bak') && !f.includes('.backup') && !f.includes('.pre-') && !f.includes('.v') || f === 'daniel.js'
);
const seen = new Set();
let changed = 0;

for (const f of files) {
  if (seen.has(f)) continue;
  seen.add(f);
  let s = fs.readFileSync(f, 'utf8');
  const orig = s;

  // browser identity → Demon Core
  s = s.replace(/browser\s*:\s*\[\s*['"]COLD[^'"]*['"]\s*,[^\]]*\]/gi, `browser: ['Demon Core', 'Chrome', '1.0']`);
  s = s.replace(/browser\s*:\s*\[\s*['"]cold[^'"]*['"]\s*,[^\]]*\]/gi, `browser: ['Demon Core', 'Chrome', '1.0']`);

  // folder / brand strings
  s = s.replace(/COLD-WA-X-TG-BUG-X-BAN-BOT/g, 'DEMON-CORE');
  s = s.replace(/Cold WA Bot/g, 'Demon Core');
  s = s.replace(/COLD WA BOT/g, 'DEMON CORE');
  s = s.replace(/Cold Bot/g, 'Demon Core');

  if (s !== orig) {
    fs.writeFileSync(f, s);
    changed++;
    console.log('✓ rebranded:', f);
  }
}
console.log('rebranded files:', changed);
NODE_EOF

# ─────── 3. Devilish menu categories ───────
node << 'NODE_EOF'
const fs = require('fs');
let s = fs.readFileSync('bughub.js', 'utf8');
const rules = [
  [/title:\s*'🤖 ANDROID BUGS',\s*emoji:\s*'🤖'/, "title: '☠ ANDROID BUGS ☠', emoji: '☠'"],
  [/title:\s*'🍎 IOS BUGS',\s*emoji:\s*'🍎'/,       "title: '☠ IOS BUGS ☠', emoji: '☠'"],
  [/title:\s*'👥 GROUP BUGS',\s*emoji:\s*'👥'/,     "title: '☠ GROUP BUGS ☠', emoji: '☠'"],
  [/title:\s*'⚡ CROSS-PLATFORM',\s*emoji:\s*'⚡'/, "title: '⛧ CROSS-PLATFORM ⛧', emoji: '⛧'"]
];
let c = 0;
for (const [re, rep] of rules) { if (re.test(s)) { s = s.replace(re, rep); c++; } }
fs.writeFileSync('bughub.js', s);
console.log('✓ bughub devilish categories: ' + c + '/4');
NODE_EOF

# ─────── 4. theme.js ───────
cat > theme.js << 'THEME_EOF'
// ⛧ DEMON CORE ⛧ theme module — colors, emoji, branding

const THEME = {
  brand:      '⛧ DEMON CORE ⛧',
  brand_full: '⛧ 𝐃 𝐄 𝐌 𝐎 𝐍 ⛧ 𝐂 𝐎 𝐑 𝐄 ⛧',
  tagline:    'where the void speaks',
  version:    'v3.0.0-demonic',

  divider:    '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯',
  subdivider: '─────────────────────',
  arrow:      '⇒',
  bullet:     '⛧',

  emoji: {
    skull: '☠', fire: '🔥', blood: '🩸', demon: '👹',
    devil: '⛧', void: '🕳', chain: '⛓', bolt:  '⚡',
    cross: '⁶⁶⁶', death: '💀'
  },

  headers: {
    main:  '⛧ 𝐃 𝐄 𝐌 𝐎 𝐍 ⛧ 𝐂 𝐎 𝐑 𝐄 ⛧\n⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯',
    menu:  '☠ DEMON MENU ☠\n⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯',
    bug:   '🔥 BUG FIRED 🔥',
    error: '☠ ERROR ☠',
    warn:  '⛧ WARNING ⛧',
    ok:    '⚡ OK ⚡',
    sys:   '🩸 SYSTEM 🩸'
  },

  status: {
    online: '🔥 ONLINE', offline: '☠ OFFLINE',
    firing: '⚡ FIRING', dead: '💀 DEAD', alive: '🩸 ALIVE'
  }
};

function wrap(title, body) {
  return `${THEME.brand_full}\n${THEME.divider}\n\n${THEME.emoji.skull} *${title}*\n\n${body}\n\n${THEME.divider}\n_${THEME.tagline}_`;
}
function header(text) { return `⛧ ${text} ⛧`; }
function entry(key, label) { return `⛧ ${key} ⇒ ${label}`; }
function ok(text) { return `⚡ ${text}`; }
function err(text) { return `☠ ${text}`; }

module.exports = { THEME, wrap, header, entry, ok, err };
THEME_EOF
echo "✓ theme.js created"

echo ""
echo "⛧ FIX + REBRAND DONE"
echo ""
echo "── verify ──"
node -e "const p=require('./demon-payloads')(()=>null); console.log('  hellscream:', !!p.PAYLOAD_ALIASES['demon.hellscream_x']); console.log('  bulldozer:', !!p.PAYLOAD_ALIASES['demon.bulldozer']); console.log('  combo2:', !!p.PAYLOAD_ALIASES['demon.combo2']); console.log('  banishment:', !!p.PAYLOAD_ALIASES['demon.banishment']);" 2>&1 | head -10
echo ""
node -e "const m=require('./multivector'); const r=m.verifyAliases(); console.log('  vectors:', r.total, 'resolved:', r.resolved, 'missing:', r.missing); if(r.missing) console.log('  ✗ dead:', r.missingList.join(', '));" 2>&1 | head -10
echo ""
node -e "const t=require('./theme'); console.log(t.wrap('DEMON CORE ONLINE', '🔥 the void speaks 🔥'));"
