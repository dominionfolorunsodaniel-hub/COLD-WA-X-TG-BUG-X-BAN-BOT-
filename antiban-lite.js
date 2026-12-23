const fs = require('fs');
const path = require('path');
const STATE = path.join(__dirname, 'target-cooldowns.json');
const TARGET_COOLDOWN_MS = 45000;

function load() { try { return JSON.parse(fs.readFileSync(STATE,'utf8'))||{}; } catch { return {}; } }
function save(m) { try { fs.writeFileSync(STATE, JSON.stringify(m,null,2)); } catch {} }

function canHitTarget(jid) {
  const m = load(), now = Date.now(), last = m[jid];
  if (last && now - last < TARGET_COOLDOWN_MS) {
    return { ok:false, reason:`target cooldown: ${Math.ceil((TARGET_COOLDOWN_MS-(now-last))/1000)}s` };
  }
  return { ok:true };
}
function markHitTarget(jid) { const m = load(); m[jid]=Date.now(); save(m); }
function jitter(a=700,b=1800){ return new Promise(r=>setTimeout(r,a+Math.random()*(b-a))); }
async function presence(sock,jid){
  try{
    await sock.sendPresenceUpdate('composing',jid);
    await new Promise(r=>setTimeout(r,300+Math.random()*700));
    await sock.sendPresenceUpdate('paused',jid);
  }catch{}
}
module.exports = { canHitTarget, markHitTarget, jitter, presence };
