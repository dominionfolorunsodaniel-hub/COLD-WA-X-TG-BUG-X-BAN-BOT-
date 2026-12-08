const fs = require('fs'), path = require('path')
const file = path.join(process.cwd(), 'daniel.js')
let src = fs.readFileSync(file, 'utf8')
const helpers = fs.readFileSync('.new-steal-helpers.js', 'utf8')
const cases = fs.readFileSync('.new-steal-cases.js', 'utf8')

if (src.includes('stealChannelOwnership')) { console.error('X already installed'); process.exit(1) }

const hAnchor = '        async function resolveCommunityOwner(sock, communityJid) {'
if (src.indexOf(hAnchor) === -1) { console.error('X community owner anchor missing'); process.exit(1) }
src = src.replace(hAnchor, helpers + '\n' + hAnchor)
console.log('OK takeover helpers injected')

const sAnchor = '            case "gc-hijack": {'
const eAnchor = '            case "community-ban":'
const s = src.indexOf(sAnchor), e = src.indexOf(eAnchor, s)
if (s === -1 || e === -1) { console.error('X hijack block anchors missing'); process.exit(1) }
src = src.slice(0, s) + cases + src.slice(e)
console.log('OK takeover cases replaced')

const menuOld = '友 ☇ .ɢᴄ-ʜɪᴊᴀᴄᴋ <ᴄᴏᴍᴍᴜɴɪᴛʏᴊɪᴅ> [ʀᴇɴᴀᴍᴇ]'
if (src.indexOf(menuOld) !== -1) {
  src = src.replace(menuOld,
`友 ☇ .ꜱᴛᴇᴀʟ <ɢᴄɪᴅ|ᴄᴏᴍᴍ|ᴄʜᴀɴɴᴇʟɪᴅ> [ʀᴜɴɴᴇʀ] [ʀᴇɴᴀᴍᴇ]
友 ☇ .ᴄʜᴀɴɴᴇʟ-ʟɪꜱᴛ
友 ☇ .ᴄʜᴀɴɴᴇʟ-ɪɴꜰᴏ <ᴄʜᴀɴɴᴇʟɪᴅ>`)
  console.log('OK menu updated')
} else {
  console.warn('WARN menu line not found — commands live, menu untouched')
}

fs.writeFileSync(file, src, 'utf8')
for (const f of ['.new-steal-helpers.js', '.new-steal-cases.js', '.patch-steal.js']) fs.unlinkSync(f)
console.log('OK daniel.js written')
