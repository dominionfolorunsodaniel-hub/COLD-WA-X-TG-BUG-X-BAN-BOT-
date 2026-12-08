#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")"

echo "[1/2] patching .menu to prepend MP4"
cat > patch-menu-video.js << 'PJS_EOF'
'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'daniel.js';
const BACKUP = TARGET + '.bak-mvid-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);

// marker: the line just before the interactive is built
const marker = 'const interactiveMessage = proto.Message.InteractiveMessage.create({';
if (src.includes('__menuVideoPrepended')) {
  console.log('  ℹ already patched');
  process.exit(0);
}
const idx = src.indexOf(marker);
if (idx === -1) {
  console.error('  ✗ interactive marker not found — abort');
  process.exit(1);
}

const inject = [
  '/* __menuVideoPrepended */',
  '                try {',
  '                    const _mvp = require("path").join(__dirname, "menu.mp4");',
  '                    if (require("fs").existsSync(_mvp)) {',
  '                        const _mvb = require("fs").readFileSync(_mvp);',
  '                        await daddyshy.sendMessage(from, {',
  '                            video: _mvb,',
  '                            caption: teks,',
  '                            mimetype: "video/mp4",',
  '                            gifPlayback: false',
  '                        }, { quoted: msg });',
  '                    }',
  '                } catch (_mve) {',
  '                    console.log("[MENU] video prepend err:", _mve.message);',
  '                }',
  ''
].join('\n');

src = src.slice(0, idx) + inject + src.slice(idx);
fs.writeFileSync(TARGET, src);

try {
  execSync('node --check daniel.js', { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK');
  console.log('  ✓ backup: ' + require('path').basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
PJS_EOF
node patch-menu-video.js

echo "[2/2] verifying"
node --check daniel.js && echo "  ✓ daniel.js valid"
echo ""
echo "DONE."
echo ""
echo "NEXT: drop your mp4 into the bot root as 'menu.mp4'"
echo "  cp /path/to/yourfile.mp4 ~/COLD-WA-X-TG-BUG-X-BAN-BOT-/menu.mp4"
echo ""
echo "Restart: pkill -f 'node index.js'; node index.js"
