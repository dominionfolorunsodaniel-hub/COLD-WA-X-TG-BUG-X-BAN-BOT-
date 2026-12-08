const fs = require('fs');
const path = './daniel.js';

if (!fs.existsSync(path)) { console.error('❌ daniel.js not found'); process.exit(1); }
let src = fs.readFileSync(path, 'utf8');

// 1) Back up FIRST — before any changes
fs.writeFileSync(path + '.pre-sticker-fix', src);
console.log('✅ backup created: daniel.js.pre-sticker-fix');

// 2) Add imports if missing
const anchor = 'const sleep = (time, unit = "ms")';
if (!src.includes(anchor)) { console.error('❌ anchor not found'); process.exit(1); }

const hasImport = /(?:const|let|var)\s*{[^}]*downloadMediaMessage[^}]*}\s*=\s*require\(['"]@whiskeysockets\/baileys['"]\)/.test(src);
const hasPino = /(?:const|let|var)\s+pinoLib\s*=/.test(src);

if (!hasImport || !hasPino) {
  const lines = [];
  if (!hasImport) lines.push("const { downloadMediaMessage } = require('@whiskeysockets/baileys')");
  if (!hasPino) lines.push("const pinoLib = require('pino')");
  src = src.replace(anchor, lines.join('\n') + '\n' + anchor);
  console.log('✅ imports added');
} else {
  console.log('ℹ️ imports already present');
}

// 3) Replace the broken call — this exact substring appears in both .sticker and .toimg
const oldCall = 'daddyshy.downloadMediaMessage({message:q})';
const newCall = 'downloadMediaMessage({key:msg.key,message:q},"buffer",{},{logger:pinoLib({level:"silent"}),reuploadRequest:daddyshy.updateMediaMessage})';

const occurrences = src.split(oldCall).length - 1;
if (occurrences === 0) {
  console.log('ℹ️ broken call pattern not found — already fixed or different syntax');
} else {
  src = src.split(oldCall).join(newCall);
  console.log(`✅ replaced ${occurrences} broken downloadMediaMessage call(s)`);
}

// 4) Write
fs.writeFileSync(path, src);
console.log('✅ daniel.js written');
console.log('   (rollback: cp daniel.js.pre-sticker-fix daniel.js)');
