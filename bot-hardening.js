'use strict';
// bot-hardening.js — proxy health, send-rate governor, honest reportban status
const fs = require('fs-extra');
const path = require('path');

const PROXIES_PATH = path.join(process.cwd(), 'proxies.json');
const STATE_PATH   = path.join(process.cwd(), 'hardening-state.json');

let _state = { sends: [], reportban: [] };
try { _state = fs.readJsonSync(STATE_PATH); } catch {}

const WINDOW_MS   = 60 * 1000;   // 1 minute window
const SOFT_LIMIT  = 25;          // sends/min before warning
const HARD_LIMIT  = 45;          // sends/min before throttle

function _saveState() {
  try { fs.writeJsonSync(STATE_PATH, _state, { spaces: 2 }); } catch {}
}

// ---- send-rate governor ----
function noteSend() {
  const now = Date.now();
  _state.sends = (_state.sends || []).filter(t => now - t < WINDOW_MS);
  _state.sends.push(now);
  _saveState();
  return _state.sends.length;
}
function rateStatus() {
  const now = Date.now();
  _state.sends = (_state.sends || []).filter(t => now - t < WINDOW_MS);
  const n = _state.sends.length;
  let level = 'ok';
  if (n >= HARD_LIMIT) level = 'throttle';
  else if (n >= SOFT_LIMIT) level = 'warn';
  return { sendsPerMin: n, soft: SOFT_LIMIT, hard: HARD_LIMIT, level };
}
async function govern(sendFn) {
  const s = rateStatus();
  if (s.level === 'throttle') {
    const wait = 3000 + Math.floor(Math.random() * 4000);
    await new Promise(r => setTimeout(r, wait));
  } else if (s.level === 'warn') {
    await new Promise(r => setTimeout(r, 500 + Math.floor(Math.random() * 800)));
  }
  noteSend();
  return sendFn();
}

// ---- proxy health ----
async function proxyHealth() {
  let cfg;
  try { cfg = fs.readJsonSync(PROXIES_PATH); }
  catch { return { ok: false, err: 'proxies.json unreadable' }; }
  const list = cfg.list || [];
  const results = [];
  const axios = require('axios');
  const { HttpsProxyAgent } = require('https-proxy-agent');
  for (const p of list) {
    const label = p.label || 'unknown';
    const started = Date.now();
    try {
      const agent = new HttpsProxyAgent(p.url);
      const r = await axios.get('https://graph.whatsapp.com/', {
        httpsAgent: agent, timeout: 8000, validateStatus: () => true
      });
      results.push({ label, ok: true, ms: Date.now() - started, status: r.status });
    } catch (e) {
      results.push({ label, ok: false, ms: Date.now() - started, err: e.code || e.message });
    }
  }
  const alive = results.filter(r => r.ok).length;
  return { total: list.length, alive, results };
}

// ---- reportban honest status ----
// NOTE: reportban does NOT terminate accounts. It emits report signals.
// WhatsApp pattern-matches floods and restricts the REPORTER, not the target.
function noteReportban(target, outcome) {
  _state.reportban = _state.reportban || [];
  _state.reportban.push({ target, outcome, ts: Date.now() });
  if (_state.reportban.length > 200) _state.reportban = _state.reportban.slice(-200);
  _saveState();
}
function reportbanStatus() {
  const recent = (_state.reportban || []).slice(-20);
  return {
    truth: 'Report signals do not terminate accounts. High-volume floods get the REPORTING number rate-limited or restricted.',
    totalLogged: (_state.reportban || []).length,
    recent
  };
}

module.exports = { noteSend, rateStatus, govern, proxyHealth, noteReportban, reportbanStatus };
