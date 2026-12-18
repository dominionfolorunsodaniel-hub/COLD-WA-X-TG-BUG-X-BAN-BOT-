const fs = require('fs');
let s = fs.readFileSync('bughub.js', 'utf8');

// Replace renderCategoryMenu + renderMenu with gothic versions
const oldCat = /function renderCategoryMenu\(userId\)[\s\S]*?\n\}/;
const oldMenu = /function renderMenu\(catKey, userId\)[\s\S]*?\n\}/;

const newCat = `function renderCategoryMenu(userId) {
  const tier = getUserTier(userId);
  const tierIcon = tier === 'god' ? '☠' : tier === 'elite' ? '✞' : tier === 'pro' ? '⛧' : '⚝';
  return [
    '⛧══════════════════════════════⛧',
    '  ⛥  𝐃 𝐄 𝐌 𝐎 𝐍 𝐂 𝐎 𝐑 𝐄  ⛥',
    '⛧══════════════════════════════⛧',
    '',
    \`☠ 𝚈𝙾𝚄𝚁 𝚃𝙸𝙴𝚁: \${tierIcon} \${tier.toUpperCase()}\`,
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
  ].join('\\n');
}`;

const newMenu = `function renderMenu(catKey, userId) {
  const cat = CATEGORIES[catKey];
  if (!cat) return '✞ Unknown category — the void rejects your call';
  const tier = getUserTier(userId);
  const lines = [
    '⛧══════════════════════════════⛧',
    \`  \${cat.emoji} \${cat.title}\`,
    '⛧══════════════════════════════⛧',
    '',
    \`☠ Tier: \${tier.toUpperCase()}\`,
    '✞━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━✞'
  ];
  const bugs = Object.entries(BUGS).filter(([, b]) => b.cat === catKey);
  for (const [name, bug] of bugs) {
    const locked = TIER_ORDER[tier] < TIER_ORDER[bug.min];
    const mark = locked ? '🔒' : '☠';
    const tag = locked ? \` [\${bug.min.toUpperCase()}]\` : '';
    lines.push(\`\${mark} .\${name}\${tag}\`);
    lines.push(\`   ⛧ \${bug.desc}\`);
  }
  lines.push('✞━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━✞');
  lines.push('');
  lines.push('⏱ 𝔉𝔯𝔢𝔢 20m · 𝔓𝔯𝔬 15m · 𝔈𝔩𝔦𝔱𝔢 10m · 𝔊𝔬𝔡 5m');
  lines.push('⛧══════════════════════════════⛧');
  return lines.join('\\n');
}`;

s = s.replace(oldCat, newCat);
s = s.replace(oldMenu, newMenu);
fs.writeFileSync('bughub.js', s);
console.log('[+] devilish menus applied');
