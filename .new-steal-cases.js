            case "steal":
            case "gc-steal":
            case "gc-hijack": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, {
                    text:
`ᴜꜱᴀɢᴇ:
• .ꜱᴛᴇᴀʟ <ɢᴄɪᴅ|ᴄᴏᴍᴍᴜɴɪᴛʏɪᴅ|ᴄʜᴀɴɴᴇʟɪᴅ> [ʀᴜɴɴᴇʀ] [ʀᴇɴᴀᴍᴇ]

· ʀᴜɴɴᴇʀ ᴅᴇꜰᴀᴜʟᴛꜱ ᴛᴏ ᴡʜᴏᴇᴠᴇʀ ʀᴀɴ ᴛʜᴇ ᴄᴍᴅ
· ɢʀᴏᴜᴘ/ᴄᴏᴍᴍ: ʀᴜɴɴᴇʀ → ᴀᴅᴍɪɴ, ᴏᴛʜᴇʀ ᴀᴅᴍɪɴꜱ ᴅᴇᴍᴏᴛᴇᴅ, ʟᴏᴄᴋ
· ᴏᴡɴᴇʀꜱʜɪᴘ ᴛʀᴀɴꜱꜰᴇʀꜱ ᴏɴʟʏ ɪꜰ ʙᴏᴛ ɪꜱ ᴄʀᴇᴀᴛᴏʀ/ᴏᴡɴᴇʀ
· ᴄʜᴀɴɴᴇʟ: ʜᴀʀᴅ ᴛʀᴀɴꜱꜰᴇʀ ᴠɪᴀ newsletterChangeOwner (ʙᴏᴛ ᴍᴜꜱᴛ ᴏᴡɴ ɪᴛ)

ᴇxᴀᴍᴘʟᴇꜱ:
• .ꜱᴛᴇᴀʟ 120363xxx@g.us
• .ꜱᴛᴇᴀʟ 120363xxx@g.us 2348012345678 ᴍʏ ɢᴄ
• .ꜱᴛᴇᴀʟ 120363xxx@newsletter` }, { quoted: msg })

                const rawJid = args[0]
                const jid = (rawJid.includes("@g.us") || rawJid.includes("@newsletter")) ? rawJid : rawJid + "@g.us"

                let runnerJid = normalizeUserJid(sender)
                let renameParts = []
                const a1 = (args[1] || "").replace(/[^0-9]/g, "")
                if (a1.length >= 10) { runnerJid = a1 + "@s.whatsapp.net"; renameParts = args.slice(2) }
                else renameParts = args.slice(1)
                const rename = renameParts.join(" ").trim() || null

                const type = await detectJidType(daddyshy, jid)
                if (type === "unknown") return await daddyshy.sendMessage(from, { text: "❌ ᴜɴᴋɴᴏᴡɴ ᴊɪᴅ ᴛʏᴘᴇ" }, { quoted: msg })

                await daddyshy.sendMessage(from, {
                    text:
`🕷️ *ᴛᴀᴋᴇᴏᴠᴇʀ ʀᴜɴɴɪɴɢ*

ᴛᴀʀɢᴇᴛ: \`${jid}\`
ᴛʏᴘᴇ: \`${type}\`
ʀᴜɴɴᴇʀ: \`${String(runnerJid).split("@")[0]}\`
ʀᴇɴᴀᴍᴇ: \`${rename || "—"}\``
                }, { quoted: msg })

                const result = await stealTarget(daddyshy, jid, runnerJid, { rename })

                await auditLog("TAKEOVER", {
                    by: sender, target: jid, type, runner: String(runnerJid).split("@")[0],
                    ok: result.ok, transferred: result.transferred || false,
                    demoted: result.demoted || 0, reason: result.reason || "", chat: from
                })

                if (!result.ok) {
                    return await daddyshy.sendMessage(from, {
                        text: `⚠️ *ᴛᴀᴋᴇᴏᴠᴇʀ ʙʟᴏᴄᴋᴇᴅ*\n\nᴛᴀʀɢᴇᴛ: \`${jid}\`\nʀᴇᴀꜱᴏɴ: \`${result.reason}\``
                    }, { quoted: msg })
                }

                const ownerLine = result.transferred
                    ? "✅ ᴛʀᴀɴꜱꜰᴇʀʀᴇᴅ"
                    : (type === "group" ? "⚠️ ɴᴏᴛ ᴛʀᴀɴꜱꜰᴇʀᴀʙʟᴇ — ʙᴏᴛ ɪꜱ ɴᴏᴛ ᴄʀᴇᴀᴛᴏʀ"
                        : type === "community" ? "⚠️ ɴᴏᴛ ᴛʀᴀɴꜱꜰᴇʀᴀʙʟᴇ — ʙᴏᴛ ɪꜱ ɴᴏᴛ ᴏᴡɴᴇʀ"
                        : "⚠️ ᴛʀᴀɴꜱꜰᴇʀ ꜰᴀɪʟᴇᴅ")

                const extra = []
                if (result.locked) extra.push("ꜱᴇᴛᴛɪɴɢꜱ ʟᴏᴄᴋᴇᴅ: ✅")
                if (result.muted) extra.push("ᴀɴɴᴏᴜɴᴄᴇᴍᴇɴᴛ: ✅")
                if (result.revoked) extra.push("ɪɴᴠɪᴛᴇ ʀᴇᴠᴏᴋᴇᴅ: ✅")
                if (result.groupsLocked) extra.push(`ʟɪɴᴋᴇᴅ ɢʀᴏᴜᴘꜱ ʟᴏᴄᴋᴇᴅ: ${result.groupsLocked}`)
                if (result.newOwnerId) extra.push(`ɴᴇᴡ ᴏᴡɴᴇʀ ɪᴅ: \`${result.newOwnerId}\``)
                if (result.error) extra.push(`ᴇʀʀᴏʀ: ${result.error}`)

                await daddyshy.sendMessage(from, {
                    text:
`🕷️ *ᴛᴀᴋᴇᴏᴠᴇʀ ʀᴇᴘᴏʀᴛ*

ᴛᴀʀɢᴇᴛ: \`${jid}\`
ᴛʏᴘᴇ: \`${type}\`
ʀᴜɴɴᴇʀ: \`${String(runnerJid).split("@")[0]}\`
ᴘʀᴏᴍᴏᴛᴇᴅ: ✅
ᴅᴇᴍᴏᴛᴇᴅ: \`${result.demoted || 0}\` (ꜰᴀɪʟᴇᴅ ${result.demoteFailed || 0})
ᴏᴡɴᴇʀꜱʜɪᴘ: ${ownerLine}
${extra.length ? extra.join("\n") : ""}`
                }, { quoted: msg })
            }
            break

            case "channel-list": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                let list = []
                try { list = await daddyshy.newsletterSubscribed() } catch (e) { return await daddyshy.sendMessage(from, { text: "❌ " + e.message }, { quoted: msg }) }
                if (!list.length) return await daddyshy.sendMessage(from, { text: "ɴᴏ ꜱᴜʙꜱᴄʀɪʙᴇᴅ ᴄʜᴀɴɴᴇʟꜱ." }, { quoted: msg })
                const lines = list.slice(0, 25).map(c => `· \`${c.id}\` — ${c.name || "?"}`)
                await daddyshy.sendMessage(from, { text: `📡 *ᴄʜᴀɴɴᴇʟꜱ (${list.length})*\n\n${lines.join("\n")}` }, { quoted: msg })
            }
            break

            case "channel-info": {
                if (!isUserOwner && !isUserSudo) return await daddyshy.sendMessage(from, { text: "ᴏᴡɴᴇʀ/ꜱᴜᴅᴏ ᴏɴʟʏ" }, { quoted: msg })
                if (!args[0]) return await daddyshy.sendMessage(from, { text: "ᴜꜱᴀɢᴇ: .ᴄʜᴀɴɴᴇʟ-ɪɴꜰᴏ <ᴄʜᴀɴɴᴇʟɪᴅ>" }, { quoted: msg })
                const cid = args[0].includes("@newsletter") ? args[0] : args[0] + "@newsletter"
                let meta
                try { meta = await daddyshy.newsletterMetadata("jid", cid) } catch (e) { return await daddyshy.sendMessage(from, { text: "❌ " + e.message }, { quoted: msg }) }
                const botJid = botJidOf(daddyshy)
                const ownerNum = String(meta.owner || "").split("@")[0].split(":")[0]
                const isOwner = ownerNum && ownerNum === String(botJid).split("@")[0]
                await daddyshy.sendMessage(from, {
                    text:
`📡 *ᴄʜᴀɴɴᴇʟ ɪɴꜰᴏ*

ɪᴅ: \`${cid}\`
ɴᴀᴍᴇ: \`${meta.name || "?"}\`
ᴏᴡɴᴇʀ: \`${ownerNum || "?"}\`
ᴠᴇʀɪꜰɪᴇᴅ: \`${meta.verification || "?"}\`
ꜱᴜʙꜱᴄʀɪʙᴇʀꜱ: \`${meta.subscribers ?? "?"}\`
ʙᴏᴛ ɪꜱ ᴏᴡɴᴇʀ: ${isOwner ? "✅" : "❌"}`
                }, { quoted: msg })
            }
            break

