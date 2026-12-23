const fs = require('fs');
const path = require('path');
const SHIELD_FILE = path.join(__dirname, 'antibug-shield.json');

function loadShield() {
  try { return JSON.parse(fs.readFileSync(SHIELD_FILE,'utf8'))||{protected:[]}; }
  catch { return {protected:[]}; }
}
function saveShield(d) { try { fs.writeFileSync(SHIELD_FILE, JSON.stringify(d,null,2)); } catch {} }

function isGod(userId) {
  try {
    const prem = JSON.parse(fs.readFileSync(path.join(__dirname,'premium.json'),'utf8'))||{};
    const u = prem[userId];
    return u && (u.tier === 'god' || u.tier === 'reseller');
  } catch { return false; }
}

function check(targetJid) {
  const d = loadShield();
  if (d.protected.includes(targetJid)) return true;
  // auto-protect god/reseller tier numbers
  const num = String(targetJid).replace(/[^0-9]/g,'');
  try {
    const prem = JSON.parse(fs.readFileSync(path.join(__dirname,'premium.json'),'utf8'))||{};
    for (const [k,v] of Object.entries(prem)) {
      if (v && (v.tier==='god'||v.tier==='reseller')) {
        if (String(k).replace(/[^0-9]/g,'') === num) return true;
      }
    }
  } catch {}
  return false;
}

function protect(jid) {
  const d = loadShield();
  if (!d.protected.includes(jid)) { d.protected.push(jid); saveShield(d); }
}
function unprotect(jid) {
  const d = loadShield();
  d.protected = d.protected.filter(x => x !== jid);
  saveShield(d);
}
module.exports = { check, protect, unprotect, isGod };
