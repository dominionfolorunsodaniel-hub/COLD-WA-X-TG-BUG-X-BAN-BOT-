'use strict'
const fs = require('fs')
const src = fs.readFileSync('daniel.js', 'utf8')

// Grab every case "xxx": and every case 'xxx':
const re = /case\s+["']([a-zA-Z0-9_-]+)["']\s*:/g
const cmds = new Set()
let m
while ((m = re.exec(src))) cmds.add(m[1])

// Flag patterns
const BAN_RE = /ban|report|reaper|silence|kick|warn|suspend|block|appeal|bancheck|checkban/i
const LOOP_RE = /stop|status|list|variants|discover|loop/i
const PERMA_RE = /perma/i

const all = [...cmds].sort()
const ban = all.filter(c => BAN_RE.test(c))
const loop = all.filter(c => LOOP_RE.test(c) && !BAN_RE.test(c))
const perma = all.filter(c => PERMA_RE.test(c))
const normal = all.filter(c => !BAN_RE.test(c) && !LOOP_RE.test(c) && !PERMA_RE.test(c))

console.log('\n=== COMMAND AUDIT — total: ' + all.length + ' ===\n')

console.log('🔴 BAN / REPORT / SILENCE / REAPER (' + ban.length + ') — YOU SAID REMOVE:')
ban.forEach(c => console.log('   .' + c))

console.log('\n🟡 STOP / STATUS / LIST / VARIANTS (' + loop.length + ') — you said remove:')
loop.forEach(c => console.log('   .' + c))

console.log('\n🟣 PERMA commands (' + perma.length + ') — god only, keep?')
perma.forEach(c => console.log('   .' + c))

console.log('\n🟢 NORMAL commands (' + normal.length + ') — keep:')
normal.forEach(c => console.log('   .' + c))

console.log('\n=== SAVE TO FILE ===')
const out = { all, ban, loop, perma, normal }
fs.writeFileSync('cmd_audit.json', JSON.stringify(out, null, 2))
console.log('Saved: cmd_audit.json')
console.log('\nTo remove all ban+report+silence+reaper commands, paste this ONE line after review:')
console.log('  node -e "const a=require(\'./cmd_audit.json\'); console.log(JSON.stringify([...a.ban,...a.loop]))"')
