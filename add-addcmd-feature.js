const fs = require('fs');
const path = './daniel.js';
let src = fs.readFileSync(path, 'utf8');

fs.writeFileSync(path + '.pre-addcmd', src);
console.log('✅ backup: daniel.js.pre-addcmd');

if (!fs.existsSync('./simple-commands.json')) {
  fs.writeFileSync('./simple-commands.json', JSON.stringify({}, null, 2));
  console.log('✅ created simple-commands.json');
}

// EXACT marker from line 664
const switchMarker = 'switch (command) {';
const switchIdx = src.indexOf(switchMarker);
if (switchIdx === -1) {
  console.error('❌ Could not find "switch (command) {" — aborting.');
  process.exit(1);
}
console.log('✅ found switch at byte offset', switchIdx);

let lineStart = src.lastIndexOf('\n', switchIdx) + 1;

const jsonLookup = `
            // === SIMPLE COMMANDS LOADER (auto-added) ===
            try {
              const _scPath = require('path').join(__dirname, 'simple-commands.json');
              if (require('fs').existsSync(_scPath)) {
                const _simpleCmds = JSON.parse(require('fs').readFileSync(_scPath, 'utf8'));
                if (_simpleCmds[command] !== undefined) {
                  const _reply = typeof _simpleCmds[command] === 'string' ? _simpleCmds[command] : _simpleCmds[command].text;
                  return await daddyshy.sendMessage(from, { text: _reply }, { quoted: msg });
                }
              }
            } catch (e) { console.error('simple-commands err:', e.message); }
            // === END SIMPLE COMMANDS LOADER ===

`;

if (src.includes('SIMPLE COMMANDS LOADER')) {
  console.log('ℹ️ simple commands loader already present');
} else {
  src = src.slice(0, lineStart) + jsonLookup + src.slice(lineStart);
  // offset shifted by inserted text length
  console.log('✅ simple-commands loader inserted');
}

// Re-find switch (offset moved)
const newSwitchIdx = src.indexOf(switchMarker);
const braceIdx = src.indexOf('{', newSwitchIdx);

const caseAdd = `
            case "addcmd": {
              const _raw = args.join(" ");
              const _sp = _raw.indexOf(" ");
              if (_sp === -1) return await daddyshy.sendMessage(from, { text: "❌ Usage: .addcmd <name> <reply>" }, { quoted: msg });
              const _name = _raw.slice(0, _sp).toLowerCase().replace(/[^a-z0-9_-]/g, "");
              const _replyText = _raw.slice(_sp + 1).trim();
              if (!_name || !_replyText) return await daddyshy.sendMessage(from, { text: "❌ Bad name or empty reply" }, { quoted: msg });
              try {
                const _p = require('path').join(__dirname, 'simple-commands.json');
                const _db = require('fs').existsSync(_p) ? JSON.parse(require('fs').readFileSync(_p, 'utf8')) : {};
                const _existed = !!_db[_name];
                _db[_name] = _replyText;
                require('fs').writeFileSync(_p, JSON.stringify(_db, null, 2));
                return await daddyshy.sendMessage(from, { text: \`✅ \${_existed ? 'Updated' : 'Added'}: .\${_name}\` }, { quoted: msg });
              } catch (e) { return await daddyshy.sendMessage(from, { text: \`❌ \${e.message}\` }, { quoted: msg }); }
            }
`;

if (src.includes('case "addcmd"')) {
  console.log('ℹ️ .addcmd already present');
} else {
  src = src.slice(0, braceIdx + 1) + caseAdd + src.slice(braceIdx + 1);
  console.log('✅ .addcmd case inserted');
}

fs.writeFileSync(path, src);
console.log('✅ daniel.js written');
console.log('   rollback: cp daniel.js.pre-addcmd daniel.js');
