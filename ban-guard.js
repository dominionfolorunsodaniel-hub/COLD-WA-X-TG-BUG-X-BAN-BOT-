// ban-guard.js — shared ban/block detection for all bug modules
const fs = require('fs-extra');
const path = require('path');
const _COOLDOWN_PATH = path.join(process.cwd(), 'ban-cooldown.json');
const _BAN_COOLDOWN_MS = 60 * 60 * 1000;

function _load() { try { return fs.readJsonSync(_COOLDOWN_PATH) || {}; } catch { return {}; } }
function _save(c) { try { fs.writeJsonSync(_COOLDOWN_PATH, c, { spaces: 2 }); } catch {} }

function isBanSignal(err) {
  if (!err) return false;
  const msg = String(err.message || err || '').toLowerCase();
  const code = err.output?.statusCode || err.statusCode || err.status || 0;
  if ([401, 403, 429].includes(code)) return true;
  const sigs = ['not-authorized','forbidden','blocked','banned','spam','rate-overlimit','too-many','not_authorized'];
  return sigs.some(s => msg.includes(s));
}
function isCoolingDown(target) {
  const c = _load(); const last = c[target] || 0;
  return (Date.now() - last) < _BAN_COOLDOWN_MS;
}
function setCooldown(target, reason) {
  const c = _load(); c[target] = Date.now(); _save(c);
  console.log('[BAN-GUARD] cooldown ' + target + ' reason=' + (reason || 'unknown'));
}
function clearCooldown(target) {
  const c = _load(); delete c[target]; _save(c);
}
function listCooldowns() {
  const c = _load(); const now = Date.now();
  return Object.entries(c)
    .map(([t, ts]) => ({ target: t, remainingMs: Math.max(0, _BAN_COOLDOWN_MS - (now - ts)) }))
    .filter(x => x.remainingMs > 0);
}
module.exports = { isBanSignal, isCoolingDown, setCooldown, clearCooldown, listCooldowns, _BAN_COOLDOWN_MS };
