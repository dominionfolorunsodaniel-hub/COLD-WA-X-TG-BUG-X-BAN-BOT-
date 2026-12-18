const fs = require('fs');
let s = fs.readFileSync('bughub.js', 'utf8');
const old = `function getUserTier(userId) {
  const p = loadPremium();
  const u = p.users && p.users[String(userId)];
  if (!u) return 'free';
  const now = Date.now();
  if (u.expiresAt && now > u.expiresAt) return 'free';
  return u.tier || 'free';
}`;
const neu = `function getUserTier(userId) {
  const id = String(userId).replace(/@.*$/, '');
  const p = loadPremium();
  const u = p.users && (p.users[id] || p.users[String(userId)]);
  if (!u) return 'free';
  const now = Date.now();
  if (u.expiresAt && now > u.expiresAt) return 'free';
  return u.tier || 'free';
}`;
if (s.includes(neu)) { console.log('[=] already fixed'); process.exit(0); }
if (!s.includes(old)) { console.error('[x] original block not found'); process.exit(1); }
s = s.replace(old, neu);
fs.writeFileSync('bughub.js', s);
console.log('[+] getUserTier fixed — JID-safe');
