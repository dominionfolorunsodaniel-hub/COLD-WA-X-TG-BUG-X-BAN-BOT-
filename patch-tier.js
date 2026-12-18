const fs = require('fs');
let src = fs.readFileSync('daniel.js', 'utf8');
let lines = src.split('\n');

const MAP = [
  ['blankcrash','blank-crash'],['blankfreeze','blank-freeze'],['blankperma','blank-perma'],
  ['android.bomb','android-bomb'],['android.ghost','android-ghost'],['android.ghosttext','android-ghosttext'],
  ['crash-ios','ios-crash'],['ios-delay','ios-delay'],['ios-freeze','ios-freeze'],
  ['ios.hollow','ios-hollow'],['ios.poll','ios-poll'],['ios.vanish','ios-vanish'],
  ['combo-kill','combo-kill'],['call-bomb','call-bomb'],
  ['hijack','group-hijack'],['hijack-steal','group-hijack-steal'],
  ['gc-hijack','group-hijack'],['gcownerban','group-owner-ban'],
  ['group.haunt','group-haunt'],['group.presence','group-presence'],['group.watch','group-watch'],
  ['lock-gc','group-lock'],['lock-target','target-lock']
];

function mkCheck(hubKey) {
  return `        try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'${hubKey}'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } } catch(_e){}`;
}

let patched=0, missed=[], skipped=[];

for (const [caseName, hubKey] of MAP) {
  const idx = lines.findIndex(l => l.includes(`case "${caseName}":`));
  if (idx === -1) { missed.push(caseName); continue; }
  const look = lines.slice(idx, idx+6).join('\n');
  if (look.includes('_sId')) { skipped.push(caseName); continue; }
  let hit = false;
  for (let i = idx+1; i < Math.min(idx+7, lines.length); i++) {
    if (lines[i].includes('!isUserOwner')) { lines[i] = mkCheck(hubKey); hit=true; break; }
  }
  if (!hit) lines.splice(idx+1, 0, mkCheck(hubKey));
  patched++;
}

fs.writeFileSync('daniel.js', lines.join('\n'));
console.log('Patched:', patched, '| Missed:', missed.join(',')||'none', '| Skipped:', skipped.join(',')||'none');
