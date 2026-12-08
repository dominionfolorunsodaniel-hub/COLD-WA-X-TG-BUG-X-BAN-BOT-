'use strict';
const fs = require('fs');
const targets = ['index.js', 'daniel.js', 'config.js', 'telegram bot.js', 'package.json'];
const report = { generatedAt: new Date().toISOString(), files: {} };

for (const f of targets) {
  if (!fs.existsSync(f)) { report.files[f] = { status: 'MISSING' }; continue; }
  const src = fs.readFileSync(f, 'utf8');
  if (f.endsWith('.json')) {
    try { report.files[f] = { status: 'ok', bytes: src.length, keys: Object.keys(JSON.parse(src)) }; }
    catch (e) { report.files[f] = { status: 'parse_error', err: e.message }; }
    continue;
  }
  const requires = [...src.matchAll(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m => m[1]);
  const cases    = [...src.matchAll(/\bcase\s+['"]([^'"]+)['"]\s*:/g)].map(m => m[1]);
  const fns      = [...src.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]);
  const consts   = [...src.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\(|function)/g)].map(m => m[1]);
  const count    = (re) => (src.match(re) || []).length;
  const has      = (s) => src.includes(s) ? 1 : 0;

  report.files[f] = {
    status: 'ok', bytes: Buffer.byteLength(src), lines: src.split('\n').length,
    requires: [...new Set(requires)],
    switchCases: cases, switchCount: cases.length,
    functions: [...new Set([...fns, ...consts])],
    fnCount: new Set([...fns, ...consts]).size,
    flags: {
      eval: count(/\beval\s*\(/g),
      newFunction: count(/new\s+Function\s*\(/g),
      childProcess: count(/require\(\s*['"]child_process['"]\s*\)/g),
      execSync: count(/\bexecSync\s*\(/g),
      exec: count(/(?<!Sync\b)(?<!\.)\bexec\s*\(/g),
      readFileSync: count(/readFileSync\s*\(/g),
      writeFileSync: count(/writeFileSync\s*\(/g),
      writeFile: count(/\.writeFile\s*\(/g),
      tryCatch: count(/\btry\s*\{/g),
      catchBlocks: count(/\bcatch\s*\(/g),
      processOn: count(/process\.on\s*\(/g),
      unhandledRejection: has('unhandledRejection'),
      uncaughtException: has('uncaughtException'),
      sigint: has('SIGINT'), sigterm: has('SIGTERM'),
      pino: has('pino'), loggerUsage: /logger\.(info|warn|error|debug)/.test(src) ? 1 : 0,
      consoleLog: count(/console\.(log|warn|error|info)\s*\(/g),
      dotenv: has('dotenv'),
      useMultiFileAuthState: has('useMultiFileAuthState'),
      makeWASocket: has('makeWASocket'),
      connectionUpdate: has('connection.update'),
      disconnectReason: has('DisconnectReason'),
      setInterval: count(/setInterval\s*\(/g), setTimeout: count(/setTimeout\s*\(/g),
      fsReadFile: count(/fs\.readFile\s*\(/g), fsWriteFile: count(/fs\.writeFile\s*\(/g),
    },
  };
}
console.log(JSON.stringify(report, null, 2));
