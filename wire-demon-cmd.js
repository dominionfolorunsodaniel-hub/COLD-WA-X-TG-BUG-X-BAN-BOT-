const fs = require('fs');
let s = fs.readFileSync('daniel.js', 'utf8');
if (s.includes('fireDemon')) { console.log('[=] already wired'); process.exit(0); }
const marker = 'case "bughub": {';
if (!s.includes(marker)) { console.error('[x] bughub case not found'); process.exit(1); }
const wire = `case "demon": {
  const name = args[0], target = args[1];
  if (!name || !target) return await daddyshy.sendMessage(from, { text: 'Usage: .demon <name> <number>' }, { quoted: msg });
  const { fireDemon } = require('./demon-launch');
  const r = await fireDemon(daddyshy, sender, target + '@s.whatsapp.net', name, 'demon');
  const text = r.ok ? '✅ Fired .demon ' + name + ' → ' + target : '❌ ' + (r.reason || r.error || 'failed');
  return await daddyshy.sendMessage(from, { text }, { quoted: msg });
}
case "chain": {
  const name = args[0], target = args[1];
  if (!name || !target) return await daddyshy.sendMessage(from, { text: 'Usage: .chain <name> <number>' }, { quoted: msg });
  const { fireDemon } = require('./demon-launch');
  const r = await fireDemon(daddyshy, sender, target + '@s.whatsapp.net', name, 'chain');
  const text = r.ok ? '✅ Fired .chain ' + name + ' → ' + target : '❌ ' + (r.reason || r.error || 'failed');
  return await daddyshy.sendMessage(from, { text }, { quoted: msg });
}
case "bughub": {`;
s = s.replace(marker, wire);
fs.writeFileSync('daniel.js', s);
console.log('[+] demon + chain commands wired');
