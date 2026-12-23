#!/bin/bash
set -e
cd "$(dirname "$0")"
echo "⛧ COLD-WA UPGRADE 3 — polish"

node << 'NODE_EOF'
const fs = require('fs');
let s = fs.readFileSync('multivector.js','utf8');
if (s.includes('// UPGRADE3')) { console.log('multivector already at v3'); process.exit(0); }

// 1. fix android-perma dead vectors → canonical names
s = s.replace(
  /'android-perma':\s*\[[^\]]+\]/,
  `'android-perma': ['proto5','proto6','proto7','protobomb','xaudio','xvid','sticker-1','sticker-2','freeze','sticker-v1','carousel-broadcast','carousel-quoted']`
);

// 2. add verifyAliases() — lists any dead vector on demand
s = s.replace(
  /module\.exports = \{/,
  `function verifyAliases() {
  const P = getP(null);
  if (!P) return { error: 'payloads unavailable' };
  const needed = new Set();
  for (const arr of Object.values(MULTI)) arr.forEach(v => needed.add('demon.' + v));
  for (const arr of Object.values(EXTRA_VECTORS)) arr.forEach(v => needed.add('demon.' + v));
  const resolved = [], missing = [];
  for (const alias of needed) {
    if ((P.PAYLOAD_ALIASES && P.PAYLOAD_ALIASES[alias]) || (P.DOUBLE_PAIRS && P.DOUBLE_PAIRS[alias])) resolved.push(alias);
    else missing.push(alias);
  }
  return { total: needed.size, resolved: resolved.length, missing: missing.length, missingList: missing };
}
module.exports = { verifyAliases, `
);

// 3. add error log writer
s = s.replace(
  /function getP\(sock\) \{/,
  `const _errLog = require('path').join(__dirname, 'mv-errors.log');
function _logErr(msg) {
  try { require('fs').appendFileSync(_errLog, '[' + new Date().toISOString() + '] ' + msg + '\\n'); } catch {}
}
function getP(sock) {`
);

// 4. wire error log into fireOne
s = s.replace(
  /} catch \(e\) \{ return false; \}/,
  `} catch (e) { _logErr('fireOne ' + vec + ': ' + e.message); return false; }`
);

// 5. call verifyAliases on first load
s = s.replace(
  /let _missingAliasLogged = false;/,
  `let _missingAliasLogged = false;
if (typeof setImmediate === 'function') setImmediate(() => {
  try {
    const r = verifyAliases();
    if (r && r.missing > 0) console.log('[mv] ALIAS VERIFY: ' + r.missing + '/' + r.total + ' DEAD → ' + r.missingList.join(', '));
  } catch {}
});`
);

s = '// UPGRADE3\n' + s;
fs.writeFileSync('multivector.js', s);
console.log('✓ multivector: android-perma fixed + verifyAliases + error log + boot check');
NODE_EOF

node << 'NODE_EOF'
const fs = require('fs');
let s = fs.readFileSync('demon-payloads.js','utf8');
if (s.includes('// UPGRADE3')) { console.log('demon-payloads already at v3'); process.exit(0); }

// add the 3 dead aliases + all 24 rename aliases to PAYLOAD_ALIASES
const extras = `
  // ═══ UPGRADE3: dead alias fixes + 24 rename aliases ═══
  PAYLOAD_ALIASES["demon.bulldozer"] = bulldozer;
  PAYLOAD_ALIASES["demon.combo2"]    = combo2;
  PAYLOAD_ALIASES["demon.combo3"]    = combo3;

  PAYLOAD_ALIASES["demon.hellscream_x"]      = ProtoXAudio;
  PAYLOAD_ALIASES["demon.videomaw_x"]        = protoXvid;
  PAYLOAD_ALIASES["demon.proto_v_spectre"]   = protocolbug5;
  PAYLOAD_ALIASES["demon.proto_vi_wraith"]   = protocolbug6;
  PAYLOAD_ALIASES["demon.proto_vii_revenant"]= protocolbug7;
  PAYLOAD_ALIASES["demon.dozer_prime"]       = bulldozer;
  PAYLOAD_ALIASES["demon.dozer_apex"]        = bulldozerV2;
  PAYLOAD_ALIASES["demon.hellfire_i"]        = FC1msg;
  PAYLOAD_ALIASES["demon.reckoning_ios"]     = ForcloseIos;
  PAYLOAD_ALIASES["demon.crimson_nika"]      = NikaFC;
  PAYLOAD_ALIASES["demon.tombstone"]         = DocFC;
  PAYLOAD_ALIASES["demon.combo_deluge_ii"]   = combo2;
  PAYLOAD_ALIASES["demon.combo_apocalypse_iii"] = combo3;
  PAYLOAD_ALIASES["demon.void_scream"]       = invisSqL;
  PAYLOAD_ALIASES["demon.portal_tomb"]       = PrePortDoc;
  PAYLOAD_ALIASES["demon.reapers_list"]      = CrashJids;
  PAYLOAD_ALIASES["demon.glacier_vapor"]     = XFreeze;
  PAYLOAD_ALIASES["demon.blank_storm"]       = ZyySpammerBlank;
  PAYLOAD_ALIASES["demon.void_view_ii"]      = XzVV2;
  PAYLOAD_ALIASES["demon.void_delay_ii"]     = XzVDelay2;
  PAYLOAD_ALIASES["demon.void_view_i"]       = Xzv;
  PAYLOAD_ALIASES["demon.invictus_bane"]     = invigccrash;
  PAYLOAD_ALIASES["demon.group_reckoning"]   = GCIos;
  PAYLOAD_ALIASES["demon.banishment"]        = groupBanz;
`;

// insert before the PARALLEL DOUBLE-FIRE comment
s = s.replace(
  /\/\/ =+[\s\S]*?PARALLEL DOUBLE-FIRE ENGINE/,
  extras + '\n$&'
);

s = '// UPGRADE3\n' + s;
fs.writeFileSync('demon-payloads.js', s);
console.log('✓ demon-payloads: 3 dead aliases + 24 rename aliases added');
NODE_EOF

node << 'NODE_EOF'
const fs = require('fs');
let s = fs.readFileSync('safe-fire.js','utf8');
if (s.includes('// UPGRADE3')) { console.log('safe-fire already at v3'); process.exit(0); }

// extend auto-arm list to more heavy bugs
s = s.replace(
  /const PERSISTENT = \[[^\]]+\];/,
  `const PERSISTENT = ['armageddon','mega','apocalypse','ultra-stack','group-perma','ios-perma','android-perma','blank-perma','dual-strike','triple-blast','android-bomb','ios-crash'];`
);

s = '// UPGRADE3\n' + s;
fs.writeFileSync('safe-fire.js', s);
console.log('✓ safe-fire: auto-arm extended to 12 heavy bugs');
NODE_EOF

# boot check
echo ""
echo "⛧ UPGRADE 3 DONE"
echo ""
echo "verify:"
node -e "const m=require('./multivector'); const r=m.verifyAliases(); console.log('  total vectors:', r.total); console.log('  resolved:', r.resolved); console.log('  missing:', r.missing); if(r.missing>0) console.log('  ✗ dead:', r.missingList.join(', '));"
echo ""
echo "next: node index.js"
