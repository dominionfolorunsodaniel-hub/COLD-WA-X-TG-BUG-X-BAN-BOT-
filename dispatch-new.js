const bughub = require('./bughub');
const safeFire = require('./safe-fire');

const NEW_BUGS = ['poll-bomb', 'album-bomb', 'edit-storm', 'location-trap'];

async function handle(bugId, sock, from, msg, args, sender) {
  if (!NEW_BUGS.includes(bugId)) return false;
  try {
    const c = bughub.canUseBug(sender, bugId);
    if (!c.ok) {
      await sock.sendMessage(from, { text: c.reason }, { quoted: msg });
      return true;
    }
    bughub.markFired(sender);
    if (args && args[0]) {
      await safeFire.fireMulti(sock, bugId, args, msg);
    }
    return true;
  } catch (e) {
    console.error('[dispatch-new]', bugId, e.message);
    return true;
  }
}

module.exports = { handle, NEW_BUGS };
