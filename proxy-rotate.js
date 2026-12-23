// ═══ UPGRADE4: proxy rotation ═══
const fs = require('fs');
const path = require('path');
const PROXY_FILE = path.join(__dirname, 'proxies.json');

let _cache = null, _cursor = -1;

function load() {
  if (_cache) return _cache;
  try {
    const raw = JSON.parse(fs.readFileSync(PROXY_FILE, 'utf8'));
    _cache = Array.isArray(raw) ? raw : (raw.proxies || raw.list || []);
    return _cache;
  } catch { return []; }
}
function reload() { _cache = null; return load(); }

function parse(p) {
  if (!p) return null;
  if (typeof p === 'object') return p;
  const s = String(p).trim();
  try {
    const u = new URL(s.includes('://') ? s : 'http://' + s);
    return {
      host: u.hostname, port: Number(u.port) || 8080,
      user: u.username || undefined, pass: u.password || undefined
    };
  } catch {}
  const parts = s.split(':');
  if (parts.length >= 2) {
    return { host: parts[0], port: Number(parts[1]) || 8080, user: parts[2], pass: parts[3] };
  }
  return null;
}

function next() {
  const list = load();
  if (!list.length) return null;
  _cursor = (_cursor + 1) % list.length;
  return parse(list[_cursor]);
}
function random() {
  const list = load();
  if (!list.length) return null;
  return parse(list[Math.floor(Math.random() * list.length)]);
}
function count() { return load().length; }

module.exports = { next, random, parse, count, reload, load };
