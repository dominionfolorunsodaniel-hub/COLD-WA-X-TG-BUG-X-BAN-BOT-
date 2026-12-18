// gate-ref.js — Telegram join-gate + referral system + user tracking
const fs = require('fs-extra');
const path = require('path');
const https = require('https');

const USERS_PATH = path.join(process.cwd(), 'users-db.json');
const REF_PATH   = path.join(process.cwd(), 'referrals.json');

function _load(p, def) { try { return fs.readJsonSync(p) || def; } catch { return def; } }
function _save(p, v) { try { fs.writeJsonSync(p, v, { spaces: 2 }); } catch (e) { console.log('[GATE] save err:', e.message); } }

function loadUsers() { return _load(USERS_PATH, {}); }
function saveUsers(u) { _save(USERS_PATH, u); }
function loadRefs() { return _load(REF_PATH, {}); }
function saveRefs(r) { _save(REF_PATH, r); }

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = 'DMN-';
  for (let i = 0; i < 5; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return c;
}

function _tgGet(url) {
  return new Promise((resolve) => {
    https.get(url, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve({ ok: false }); } });
    }).on('error', () => resolve({ ok: false }));
  });
}

async function checkMembership(tgUserId, botToken) {
  const ch = process.env.TG_GATE_CHANNEL || '';
  const grp = process.env.TG_GATE_GROUP || '';
  if (!ch || !grp || !botToken) return { ok: false, reason: 'config-missing' };

  const chR = await _tgGet(`https://api.telegram.org/bot${botToken}/getChatMember?chat_id=${encodeURIComponent(ch)}&user_id=${tgUserId}`);
  const grR = await _tgGet(`https://api.telegram.org/bot${botToken}/getChatMember?chat_id=${encodeURIComponent(grp)}&user_id=${tgUserId}`);

  const validCh = chR.ok && ['member','administrator','creator'].includes(chR.result?.status);
  const validGr = grR.ok && ['member','administrator','creator'].includes(grR.result?.status);

  return {
    ok: validCh && validGr,
    inChannel: validCh,
    inGroup: validGr,
    chReason: chR.description || null,
    grReason: grR.description || null
  };
}

function isVerified(jid) {
  const u = loadUsers();
  return !!(u[jid] && u[jid].verified);
}

function touchUser(jid, pushName) {
  const u = loadUsers();
  const now = Date.now();
  if (!u[jid]) {
    u[jid] = {
      jid, pushName: pushName || null,
      firstSeen: now, lastSeen: now,
      commandsUsed: 0, verified: false,
      tgUserId: null, referralCode: genCode(),
      referredBy: null, referralCount: 0,
      premiumUntil: null
    };
    saveUsers(u);
    return { isNew: true, user: u[jid] };
  }
  u[jid].lastSeen = now;
  if (pushName) u[jid].pushName = pushName;
  saveUsers(u);
  return { isNew: false, user: u[jid] };
}

function markVerified(jid, tgUserId) {
  const u = loadUsers();
  if (!u[jid]) return false;
  u[jid].verified = true;
  u[jid].tgUserId = String(tgUserId);
  saveUsers(u);
  return true;
}

function applyReferral(jid, code) {
  if (!code) return { ok: false, reason: 'no-code' };
  const u = loadUsers();
  const me = u[jid];
  if (!me) return { ok: false, reason: 'unknown-user' };
  if (me.referredBy) return { ok: false, reason: 'already-referred' };

  const inviter = Object.values(u).find(x => x.referralCode === code && x.jid !== jid);
  if (!inviter) return { ok: false, reason: 'bad-code' };

  me.referredBy = code;
  inviter.referralCount = (inviter.referralCount || 0) + 1;

  if (String(process.env.REFERRAL_AUTO || 'true') === 'true') {
    const t1 = parseInt(process.env.REFERRAL_TIER1 || '5');
    const d1 = parseInt(process.env.REFERRAL_TIER1_DAYS || '3');
    const t2 = parseInt(process.env.REFERRAL_TIER2 || '10');
    const d2 = parseInt(process.env.REFERRAL_TIER2_DAYS || '7');
    let granted = 0;
    const now = Date.now();
    if (inviter.referralCount >= t2 && !inviter._t2Granted) { granted = d2; inviter._t2Granted = true; }
    else if (inviter.referralCount >= t1 && !inviter._t1Granted) { granted = d1; inviter._t1Granted = true; }
    if (granted) {
      const base = Math.max(now, inviter.premiumUntil || 0);
      inviter.premiumUntil = base + granted * 24 * 60 * 60 * 1000;
    }
  }

  saveUsers(u);
  return { ok: true, inviterJid: inviter.jid, count: inviter.referralCount };
}

function leaderboard(mode) {
  const u = loadUsers();
  const arr = Object.values(u)
    .filter(x => x.referralCount > 0 || x.referralCode)
    .sort((a, b) => (b.referralCount || 0) - (a.referralCount || 0));
  const top = mode === 'bottom' ? arr.slice(-10).reverse() : arr.slice(0, 10);
  return top.map((x, i) => `${i + 1}. ${(x.jid.startsWith('tg:') ? x.jid.slice(3) : x.jid.split('@')[0])} — ${x.referralCount || 0} refs (${x.referralCode})`);
}

function stats() {
  const u = loadUsers();
  const arr = Object.values(u);
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  return {
    total: arr.length,
    verified: arr.filter(x => x.verified).length,
    activeToday: arr.filter(x => now - x.lastSeen < day).length,
    newThisWeek: arr.filter(x => now - x.firstSeen < 7 * day).length,
    withPremium: arr.filter(x => x.premiumUntil && x.premiumUntil > now).length
  };
}

module.exports = {
  checkMembership, isVerified, touchUser, markVerified,
  applyReferral, leaderboard, stats, loadUsers, saveUsers, genCode
};
