#!/data/data/com.termux/files/usr/bin/bash
set -e
cd "$(dirname "$0")"

echo "[1/3] appending TABS_TEXT (idempotent)"
if grep -q "TABS_TEXT = {" bugmenu-scale.js; then
  echo "  ℹ already present, skipping append"
else
  cat >> bugmenu-scale.js << 'TABS_EOF'

// ---- built-in tab texts (used for all non-home tabs) ----
const TABS_TEXT = {
  android: `╭⎔ \`ᴀɴᴅʀᴏɪᴅ ʙᴜɢꜱ\`
友 ☇ .x-ᴅᴇʟᴀʏ <ɴᴜᴍʙᴇʀ>
友 ☇ .x-ʙʟᴀɴᴋ <ɴᴜᴍʙᴇʀ>
友 ☇ .xᴛᴏʀᴛ-ᴜɪ <ɴᴜᴍʙᴇʀ>
友 ☇ .x-ᴄʀᴀꜱʜ <ɴᴜᴍʙᴇʀ>
╰━━━━━━━━━━━━━━⬣
ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  ios: `╭⎔ \`ɪᴏꜱ ʙᴜɢꜱ\`
友 ☇ .ɪᴏꜱ-ᴅᴇʟᴀʏ <ɴᴜᴍʙᴇʀ>
友 ☇ .ᴄʀᴀꜱʜ-ɪᴏꜱ <ɴᴜᴍʙᴇʀ>
友 ☇ .ɪᴏꜱ-ꜰʀᴇᴇᴢᴇ <ɴᴜᴍʙᴇʀ>
╰━━━━━━━━━━━━━━⬣
ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  group: `╭⎔ \`ɢʀᴏᴜᴘ ʙᴜɢꜱ\`
友 ☇ .x-ɢᴄ <ɢʀᴏᴜᴘɪᴅ>
友 ☇ .x-ɢᴄ-ᴄʀᴀꜱʜ <ɢʀᴏᴜᴘɪᴅ>
友 ☇ .x-ɢᴄ-ꜰʀᴇᴇᴢᴇ <ɢʀᴏᴜᴘɪᴅ>
╰━━━━━━━━━━━━━━⬣
ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  extra: `╭⎔ \`ᴇxᴛʀᴀ ᴄᴏᴍᴍᴀɴᴅꜱ\`
友 ☇ .x-ᴄʀᴀꜱʜ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
友 ☇ .ɪᴏꜱ-ꜰʀᴇᴇᴢᴇ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
╰━━━━━━━━━━━━━━⬣

╭⎔ \`ɢᴄ ᴄᴏᴍᴍᴀɴᴅꜱ\`
友 ☇ .x-ɢᴄ <ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
友 ☇ .x-ɢᴄ-ᴄʀᴀꜱʜ <ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
友 ☇ .x-ɢᴄ-ꜰʀᴇᴇᴢᴇ <ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ]
友 ☇ .ɢᴄ-ᴏᴡɴᴇʀ-ʙᴀɴ <ɢᴄɪᴅ> [ᴄᴏᴜɴᴛ|ᴀᴜᴛᴏ] [ꜱᴛᴀɢɢᴇʀ]
╰━━━━━━━━━━━━━━⬣

╭⎔ \`ʙᴀɴ / ᴋɪᴄᴋ\`
友 ☇ .ʙᴀɴ <ɴᴜᴍʙᴇʀ> [ᴄᴏᴜɴᴛ] [ᴅᴜʀ] [ʀᴇᴀꜱᴏɴ]
友 ☇ .ʙᴀɴ ᴜɴʙᴀɴ <ɴᴜᴍʙᴇʀ>
友 ☇ .ᴋɪᴄᴋ @ᴜꜱᴇʀ
╰━━━━━━━━━━━━━━⬣

╭⎔ \`ᴘᴇʀᴍᴀ ʙᴜɢ\`
友 ☇ .ᴘᴇʀᴍᴀ-ʙᴜɢ <ɴᴜᴍʙᴇʀ|ɢᴄɪᴅ>
友 ☇ .ꜱᴛᴏᴘ-ʙᴜɢ <ʟᴀʙᴇʟ>
友 ☇ .ᴘᴇʀᴍᴀ-ʟɪꜱᴛ
╰━━━━━━━━━━━━━━⬣

╭⎔ \`ꜱᴄᴀʟɪɴɢ\`
100→5ᴍ · 250→30ᴍ · 500→1ʜ
750→1ʜ30ᴍ · 1000→2ʜ · ᴀᴜᴛᴏ→ʀᴇᴀᴄʜ×10
╰━━━━━━━━━━━━━━⬣

ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ`,
  perma: `╭⎔ \`ᴘᴇʀᴍᴀ ʙᴜɢ\`
友 ☇ .ᴘᴇʀᴍᴀ-ʙᴜɢ <ɴᴜᴍʙᴇʀ|ɢᴄɪᴅ>
友 ☇ .ꜱᴛᴏᴘ-ʙᴜɢ <ʟᴀʙᴇʟ>
友 ☇ .ᴘᴇʀᴍᴀ-ʟɪꜱᴛ
╰━━━━━━━━━━━━━━⬣

30ꜱ ᴛɪᴄᴋ · 1000 ʀᴇᴘᴏʀᴛꜱ/ᴛɪᴄᴋ
ᴍᴀx 2ʜ · ᴘᴇʀꜱɪꜱᴛꜱ ᴀᴄʀᴏꜱꜱ ʀᴇꜱᴛᴀʀᴛ

ʙᴀᴄᴋ → .ʙᴜɢᴍᴇɴᴜ ʜᴏᴍᴇ

│ ╭───── 💀 ʀᴇᴀᴘᴇʀ ᴍᴏᴅᴜʟᴇ ─────╮
│ │ .reaper-start <num> — Ban loop
│ │ .reaper-stop — Kill reaper
│ │ .reaper-status — Live stats
│ ╰──────────────────────────────╯

│ ╭───── ⚡ ᴄʟᴏꜱᴇ ᴍᴏᴅᴜʟᴇ ─────╮
│ │ .dm-close <num|reply> — DM close
│ │ .grp-close — Group close
│ │ .loop-status — Live stats
│ │ .loop-stop — Kill loop
│ │ .payload-list — 12 payloads
│ ╰──────────────────────────────╯

│ ╭──── 💀 ꜱᴛɪᴄᴋᴇʀʙᴏᴍʙ ────╮
│ │ .sbomb-start <num> — DM
│ │ .sbomb-grp — Group
│ │ .sbomb-stop — Kill
│ │ .sbomb-status — Stats
│ │ .sbomb-variants — List
│ ╰─────────────────────────╯

│ ╭──── 🛡️ ꜱᴀꜰᴇ ᴍᴏᴅᴇ ────╮
│ │ .safe-on — Enable guards
│ │ .safe-off — Disable guards
│ │ .safe-config — Show config
│ │ .safe-preflight — Test
│ ╰───────────────────────╯

│ ╭──── 🔒 ꜱɪʟᴇɴᴄᴇ (ᴏᴛᴘ) ────╮
│ │ .silence <num> — OTP+call flood
│ │ .silence-stop — Unlock target
│ │ .silence-status — Live stats
│ ╰───────────────────────────╯`
};
TABS_EOF
  echo "  ✓ TABS_TEXT appended"
fi

echo "[2/3] patching _buildBlob to prefer TABS_TEXT for non-home tabs"
cat > patch-blob.js << 'PJS_EOF'
'use strict';
const fs = require('fs');
const { execSync } = require('child_process');
const TARGET = 'bugmenu-scale.js';
const BACKUP = TARGET + '.bak-blob-' + Date.now();
let src = fs.readFileSync(TARGET, 'utf8');
fs.writeFileSync(BACKUP, src);

const oldBlock = [
  "  const teks = (typeof _tabTexts === 'function')",
  "    ? _tabTexts(tab, stats)",
  "    : (_tabTexts[tab] || '');"
].join('\n');

const newBlock = [
  "  let teks = (typeof _tabTexts === 'function')",
  "    ? _tabTexts(tab, stats)",
  "    : (_tabTexts[tab] || '');",
  "  if (tab !== 'home' && typeof TABS_TEXT !== 'undefined' && TABS_TEXT[tab]) {",
  "    teks = TABS_TEXT[tab];",
  "  } else if (!teks || teks.length < 10) {",
  "    teks = (typeof TABS_TEXT !== 'undefined' && TABS_TEXT[tab]) || '';",
  "  }"
].join('\n');

if (src.includes("if (tab !== 'home' && typeof TABS_TEXT")) {
  console.log('  ℹ already patched, skipping');
} else if (src.includes(oldBlock)) {
  src = src.replace(oldBlock, newBlock);
  fs.writeFileSync(TARGET, src);
  console.log('  ✓ _buildBlob patched');
} else {
  console.error('  ✗ marker not found in _buildBlob');
  process.exit(1);
}

try {
  execSync('node --check ' + TARGET, { cwd: __dirname, stdio: 'pipe' });
  console.log('  ✓ SYNTAX OK');
  console.log('  ✓ backup: ' + require('path').basename(BACKUP));
} catch (e) {
  fs.copyFileSync(BACKUP, TARGET);
  console.error('  ✗ SYNTAX ERROR — rolled back');
  console.error(e.stderr ? e.stderr.toString() : e.message);
  process.exit(1);
}
PJS_EOF
node patch-blob.js

echo "[3/3] verifying final state"
node --check bugmenu-scale.js && echo "  ✓ bugmenu-scale.js valid"
node --check daniel.js && echo "  ✓ daniel.js valid"
echo "  TABS_TEXT keys: $(grep -c '^  [a-z]*: \`' bugmenu-scale.js)"
echo ""
echo "DONE. Restart with: node index.js"
