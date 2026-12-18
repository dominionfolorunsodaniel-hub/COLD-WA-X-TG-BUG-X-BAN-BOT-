const fs = require('fs');
let s = fs.readFileSync('daniel.js', 'utf8');
let added = 0;

// 1. Add fireMulti after every existing check's markFired
const checkRe = /(try \{ const _sId=.*?canUseBug\(_sId,'([^']+)'\);.*?_h\.markFired\(_sId\); \})( \} catch\(_e\)\{\})/g;
s = s.replace(checkRe, (m, body, hubKey, tail) => {
  if (body.includes('fireMulti')) return m;
  added++;
  return body + " if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'" + hubKey + "',args,msg); }" + tail;
});

// 2. Fix android.ghost (was skipped by tier patch due to lookahead)
if (!s.includes("canUseBug(_sId,'android-ghost')")) {
  const pat = /case "android\.ghost": \{\s*\n(\s*)if \(!isUserOwner && !isUserSudo\) return;/;
  if (pat.test(s)) {
    s = s.replace(pat, (m, ind) => {
      const check = "case \"android.ghost\": {\n" + ind + "try { const _sId=(typeof sender!=='undefined'&&sender)||msg.key?.participant||msg.key?.remoteJid||from; const _h=require('./bughub'); const _isOS=(typeof isUserOwner!=='undefined'&&isUserOwner)||(typeof isUserSudo!=='undefined'&&isUserSudo); if(!_isOS){ const _c=_h.canUseBug(_sId,'android-ghost'); if(!_c.ok) return await daddyshy.sendMessage(from,{text:_c.reason},{quoted:msg}); _h.markFired(_sId); } if(typeof args!=='undefined'&&args&&args[0]){ require('./multivector').fireMulti(daddyshy,'android-ghost',args,msg); } } catch(_e){}\n" + ind + "if (!isUserOwner && !isUserSudo) return;";
      return check;
    });
    added++;
  } else {
    console.error('[!] android.ghost pattern not matched');
  }
}

fs.writeFileSync('daniel.js', s);
console.log('[+] fireMulti wired into ' + added + ' checks');
