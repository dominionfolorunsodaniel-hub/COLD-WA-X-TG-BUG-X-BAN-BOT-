const hub = require('./bughub');
let _payloads = null;
function getPayloads(sock) {
  if (!_payloads) {
    const make = require('./demon-payloads.js');
    _payloads = make(() => sock);
  }
  return _payloads;
}
async function fireDemon(sock, sender, target, name, kind) {
  const hubKey = kind === 'chain' ? 'chain-' + name : name;
  const fullAlias = kind === 'chain' ? 'chain.' + name : 'demon.' + name;
  const check = hub.canUseBug(sender, hubKey);
  if (!check.ok) return { ok: false, reason: check.reason };
  const P = getPayloads(sock);
  let fired = false, error = null;
  try {
    if (kind === 'chain' && P.CHAIN_MODES && P.CHAIN_MODES[fullAlias]) {
      const res = await Promise.allSettled(P.CHAIN_MODES[fullAlias].map(fn => fn(target)));
      fired = res.some(r => r.status === 'fulfilled');
    } else if (P.DOUBLE_PAIRS && P.DOUBLE_PAIRS[fullAlias]) {
      const res = await Promise.allSettled(P.DOUBLE_PAIRS[fullAlias].map(fn => fn(target)));
      fired = res.some(r => r.status === 'fulfilled');
    } else if (P.PAYLOAD_ALIASES && P.PAYLOAD_ALIASES[fullAlias]) {
      await P.PAYLOAD_ALIASES[fullAlias](target);
      fired = true;
    } else {
      return { ok: false, reason: 'Unknown payload: ' + fullAlias };
    }
  } catch (e) { error = e.message; }
  if (fired) hub.markFired(sender);
  return { ok: fired, error, name, target };
}
module.exports = { fireDemon, getPayloads };
