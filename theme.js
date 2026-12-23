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
