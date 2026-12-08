#!/data/data/com.termux/files/usr/bin/bash
set -e
cd "$(dirname "$0")"

echo "[1/3] writing bot-hardening.js"
cat > bot-hardening.js << 'MOD_EOF'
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
MOD_EOF
echo "  ✓ bot-hardening.js written"

echo "[2/3] patching daniel.js — wire hardening commands"
cat > patch-hardening.js << 'PJS_EOF'
'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-hard-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);
let changes = [];

if (!src.includes("require('./bot-hardening')")) {
  const eol = src.indexOf('\n');
  src = src.slice(0, eol + 1) + "const hardening = require('./bot-hardening')\n" + src.slice(eol + 1);
  changes.push('require bot-hardening');
}

const insertBefore = '            case "bugs":\n            case "bugmenu": {';
const newCases = [
'            case "ratecheck": {',
'                const _rc = hardening.rateStatus();',
'                const _rcTxt = [',
'                    "sends/min: " + _rc.sendsPerMin,',
'                    "soft limit: " + _rc.soft,',
'                    "hard limit: " + _rc.hard,',
'                    "level: " + _rc.level',
'                ].join("\\n");',
'                return await daddyshy.sendMessage(from, { text: "```" + _rcTxt + "```" }, { quoted: msg });',
'            }',
'            case "proxyhealth": {',
'                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "Owner/sudo only." }, { quoted: msg });',
'                await daddyshy.sendMessage(from, { text: "Testing proxies..." }, { quoted: msg });',
'                const _ph = await hardening.proxyHealth();',
'                const _phTxt = ["ALIVE " + _ph.alive + "/" + _ph.total]',
'                    .concat(_ph.results.map(r => (r.ok ? "OK  " : "FAIL") + " " + r.label + " " + r.ms + "ms" + (r.err ? " (" + r.err + ")" : "")))',
'                    .join("\\n");',
'                return await daddyshy.sendMessage(from, { text: "```" + _phTxt + "```" }, { quoted: msg });',
'            }',
'            case "reportban-status": {',
'                const _rs = hardening.reportbanStatus();',
'                const _rsTxt = [',
'                    _rs.truth,',
'                    "",',
'                    "logged: " + _rs.totalLogged',
'                ].concat(_rs.recent.map(r => r.target + " -> " + r.outcome + " @ " + new Date(r.ts).toISOString()))',
'                 .join("\\n");',
'                return await daddyshy.sendMessage(from, { text: "```" + _rsTxt + "```" }, { quoted: msg });',
'            }',
''].join('\n');

if (src.includes('case "ratecheck"')) {
  changes.push('cases already present');
} else if (src.includes(insertBefore)) {
  src = src.replace(insertBefore, newCases + insertBefore);
  changes.push('3 hardening cases inserted');
} else {
  console.error('ERR: marker not found');
  process.exit(1);
}

fs.writeFileSync(TARGET, src);
try {
  execSync('node --check daniel.js', { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK — ' + changes.join(', '));
  console.log('  ✓ backup: ' + require('path').basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
PJS_EOF
node patch-hardening.js

echo "[3/3] verifying"
node --check daniel.js && echo "  ✓ daniel.js valid"
node --check bot-hardening.js && echo "  ✓ bot-hardening.js valid"
echo ""
echo "DONE. New commands: .ratecheck .proxyhealth .reportban-status"
echo "Restart: node index.js"
