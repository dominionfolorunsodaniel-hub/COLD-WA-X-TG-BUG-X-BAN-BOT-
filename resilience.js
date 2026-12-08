'use strict';
// resilience.js — exponential reconnect backoff + crash counter
const fs = require('fs-extra');
const path = require('path');

const STATE_PATH = path.join(process.cwd(), 'resilience-state.json');

let _state = {
  attempts: 0,
  lastDisconnect: 0,
  lastReason: '',
  connectStart: 0,
  sessions: 0
};
try { _state = Object.assign(_state, fs.readJsonSync(STATE_PATH)); } catch {}

function _save() {
  try { fs.writeJsonSync(STATE_PATH, _state, { spaces: 2 }); } catch {}
}

function backoffMs() {
  // 1s, 2s, 4s, 8s, 16s, 30s cap, +jitter
  const base = Math.min(30000, Math.pow(2, Math.min(5, _state.attempts)) * 1000);
  return base + Math.floor(Math.random() * 1500);
}

function onConnect() {
  _state.connectStart = Date.now();
  _state.attempts = 0;      // reset on success
  _state.lastReason = '';
  _state.sessions = (_state.sessions || 0) + 1;
  _save();
}

function onDisconnect(reason) {
  _state.attempts = (_state.attempts || 0) + 1;
  _state.lastDisconnect = Date.now();
  _state.lastReason = String(reason || 'unknown').slice(0, 200);
  _save();
  return backoffMs();
}

function status() {
  return {
    attempts: _state.attempts || 0,
    nextBackoffMs: backoffMs(),
    lastReason: _state.lastReason || '',
    lastDisconnect: _state.lastDisconnect
      ? new Date(_state.lastDisconnect).toISOString()
      : 'never',
    uptimeMs: _state.connectStart ? Date.now() - _state.connectStart : 0,
    totalSessions: _state.sessions || 0
  };
}

module.exports = { backoffMs, onConnect, onDisconnect, status };
