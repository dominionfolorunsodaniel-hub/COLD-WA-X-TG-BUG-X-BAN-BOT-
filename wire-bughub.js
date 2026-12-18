const fs = require('fs');
let s = fs.readFileSync('daniel.js', 'utf8');
if (s.includes('bughub')) { console.log('[=] already wired'); process.exit(0); }
const marker = 'case "bugmenu": {';
if (!s.includes(marker)) { console.error('[x] bugmenu case not found'); process.exit(1); }

const wire = `case "bughub": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderCategoryMenu(sender) }, { quoted: msg });
}
case "android-bug": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderMenu('android-bug', sender) }, { quoted: msg });
}
case "ios-bug": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderMenu('ios-bug', sender) }, { quoted: msg });
}
case "group-bug": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderMenu('group-bug', sender) }, { quoted: msg });
}
case "cross-bug": {
  const hub = require('./bughub');
  return await daddyshy.sendMessage(from, { text: hub.renderMenu('cross-bug', sender) }, { quoted: msg });
}
case "bugmenu": {`;

s = s.replace(marker, wire);
fs.writeFileSync('daniel.js', s);
console.log('[+] bughub wired into daniel.js');
