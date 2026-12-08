'use strict';
// diagnostics.js — one-shot health snapshot
const fs = require('fs-extra');
const path = require('path');

function _exists(p) { try { fs.accessSync(p); return true; } catch { return false; } }
function _sizeKb(p) { try { return Math.round(fs.statSync(p).size / 1024) + 'KB'; } catch { return '-'; } }

function collect(deps) {
  const { daddyshy, defense, resilience, hardening, bugMenuScale } = deps;
  const out = [];
  const hr = '━'.repeat(24);

  out.push('📊 DIAGNOSTICS');
  out.push(hr);

  // process
  const mem = process.memoryUsage();
  out.push('Process');
  out.push('  pid:     ' + process.pid);
  out.push('  uptime:  ' + Math.round(process.uptime() / 60) + 'min');
  out.push('  rss:     ' + Math.round(mem.rss / 1024 / 1024) + 'MB');
  out.push('  heap:    ' + Math.round(mem.heapUsed / 1024 / 1024) + 'MB / ' + Math.round(mem.heapTotal / 1024 / 1024) + 'MB');
  out.push('');

  // connection
  out.push('Connection');
  if (daddyshy?.user) {
    out.push('  jid:     ' + daddyshy.user.id);
    out.push('  name:    ' + (daddyshy.user.name || '-'));
  } else {
    out.push('  jid:     (not connected)');
  }
  if (resilience) {
    const r = resilience.status();
    out.push('  sessions:' + r.totalSessions);
    out.push('  uptime:  ' + Math.round(r.uptimeMs / 1000) + 's');
    out.push('  attempts:' + r.attempts + ' (next backoff ' + Math.round(r.nextBackoffMs / 1000) + 's)');
    if (r.lastReason) out.push('  last:    ' + r.lastReason);
  }
  out.push('');

  // defense
  if (defense) {
    const d = defense.stats();
    out.push('Defense');
    out.push('  scanned: ' + d.scanned);
    out.push('  dropped: ' + d.dropped);
    out.push('  antibug: ' + (d.antibug.enabled ? 'ON' : 'OFF') + ' / ' + d.antibug.numbers.length + ' protected');
    if (d.recent.length) {
      out.push('  recent hits:');
      d.recent.slice(-5).forEach(h => {
        out.push('    ' + h.tag + ' from ' + h.sender + (h.protected ? ' [PROT]' : ''));
      });
    }
  } else {
    out.push('Defense: module not loaded');
  }
  out.push('');

  // hardening
  if (hardening) {
    const h = hardening.rateStatus();
    out.push('Rate');
    out.push('  sends/min:' + h.sendsPerMin + ' / ' + h.hard + ' (level: ' + h.level + ')');
  }
  out.push('');

  // menu cache
  if (bugMenuScale) {
    try {
      const s = bugMenuScale.stats();
      out.push('Menu Cache');
      out.push('  tabs cached:   ' + (s.cached || []).join(', '));
      out.push('  cooldown users:' + (s.cooldownUsers || 0));
    } catch {}
    out.push('');
  }

  // files
  out.push('Files');
  ['antibug.json','proxies.json','premium.json','premium-users.json',
   'sessions','defense-hits.json','resilience-state.json'].forEach(f => {
    out.push('  ' + f.padEnd(22) + (_exists(f) ? _sizeKb(f) : 'missing'));
  });

  return out.join('\n');
}

module.exports = { collect };
