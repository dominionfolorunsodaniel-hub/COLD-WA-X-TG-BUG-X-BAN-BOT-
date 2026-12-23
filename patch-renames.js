const fs = require('fs');
let s = fs.readFileSync('demon-payloads.js','utf8');
const aliases = {
  HELLSCREAM_X: "ProtoXAudio",
  VIDEOMAW_X: "protoXvid",
  PROTO_V_SPECTRE: "protocolbug5",
  PROTO_VI_WRAITH: "protocolbug6",
  PROTO_VII_REVENANT: "protocolbug7",
  DOZER_PRIME: "bulldozer",
  DOZER_APEX: "bulldozerV2",
  HELLFIRE_I: "FC1msg",
  RECKONING_IOS: "ForcloseIos",
  CRIMSON_NIKA: "NikaFC",
  TOMBSTONE: "DocFC",
  COMBO_DELUGE_II: "combo2",
  COMBO_APOCALYPSE_III: "combo3",
  VOID_SCREAM: "invisSqL",
  PORTAL_TOMB: "PrePortDoc",
  REAPERS_LIST: "CrashJids",
  GLACIER_VAPOR: "XFreeze",
  BLANK_STORM: "ZyySpammerBlank",
  VOID_VIEW_II: "XzVV2",
  VOID_DELAY_II: "XzVDelay2",
  VOID_VIEW_I: "Xzv",
  INVICTUS_BANE: "invigccrash",
  GROUP_RECKONING: "GCIos",
  BANISHMENT: "groupBanz"
};
let inserted = 0;
for (const [alias, orig] of Object.entries(aliases)) {
  if (s.includes(`    ${alias}: ${orig},`)) continue;
  const re = new RegExp(`(\\n\\s*${orig},)`);
  if (re.test(s)) {
    s = s.replace(re, `$1\n    ${alias}: ${orig},`);
    inserted++;
  }
}
fs.writeFileSync('demon-payloads.js', s);
console.log(`aliases inserted: ${inserted}`);
