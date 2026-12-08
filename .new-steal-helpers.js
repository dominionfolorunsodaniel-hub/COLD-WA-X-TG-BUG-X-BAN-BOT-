        function normalizeUserJid(id) {
            const raw = String(id || "").split(":")[0].split("@")[0]
            return raw ? raw + "@s.whatsapp.net" : null
        }
        function botJidOf(sock) { return normalizeUserJid(sock.user?.id) }
        async function resolveLid(sock, jid) {
            try { const r = await sock.onWhatsApp(jid); const hit = Array.isArray(r) ? r[0] : r; return hit?.lid || hit?.jid || jid } catch { return jid }
        }
        async function detectJidType(sock, jid) {
            if (jid.endsWith("@newsletter")) return "channel"
            if (!jid.endsWith("@g.us")) return "unknown"
            try { const r = await sock.communityFetchLinkedGroups(jid); if (r && (r.communityJid === jid || r.isCommunity)) return "community" } catch {}
            return "group"
        }
        async function demoteAllBut(sock, jid, keepJid, botJid, kind) {
            let demoted = 0, failed = 0
            try {
                const meta = kind === "community" ? await sock.communityMetadata(jid) : await sock.groupMetadata(jid)
                for (const p of (meta.participants || [])) {
                    if (!p.admin) continue
                    if (p.id === keepJid || p.id === botJid) continue
                    try {
                        if (kind === "community") await sock.communityParticipantsUpdate(jid, [p.id], "demote")
                        else await sock.groupParticipantsUpdate(jid, [p.id], "demote")
                        demoted++
                    } catch { failed++ }
                    await sleep(250)
                }
            } catch {}
            return { demoted, failed }
        }
        async function stealGroupOwnership(sock, groupJid, runnerJid, opts = {}) {
            const botJid = botJidOf(sock)
            let meta
            try { meta = await sock.groupMetadata(groupJid) } catch (e) { return { ok: false, reason: "metadata: " + e.message } }
            const me = (meta.participants || []).find(p => normalizeUserJid(p.id) === botJid)
            if (!me || !me.admin) return { ok: false, reason: "bot is not admin in this group" }
            const runner = normalizeUserJid(runnerJid)
            try { await sock.groupParticipantsUpdate(groupJid, [runner], "promote") } catch (e) { return { ok: false, reason: "promote: " + e.message } }
            const { demoted, failed } = await demoteAllBut(sock, groupJid, runner, botJid, "group")
            const isCreator = normalizeUserJid(meta.owner) === botJid
            let locked = false
            try { await sock.groupSettingUpdate(groupJid, "announcement"); locked = true } catch {}
            if (opts.rename) { try { await sock.groupUpdateSubject(groupJid, opts.rename) } catch {} }
            let transferred = false
            if (isCreator) { try { await sock.groupLeave(groupJid); transferred = true } catch {} }
            return { ok: true, type: "group", promoted: true, demoted, demoteFailed: failed, locked, botWasCreator: isCreator, transferred }
        }
        async function stealCommunityOwnership(sock, communityJid, runnerJid, opts = {}) {
            const botJid = botJidOf(sock)
            let meta
            try { meta = await sock.communityMetadata(communityJid) } catch (e) { return { ok: false, reason: "metadata: " + e.message } }
            const runner = normalizeUserJid(runnerJid)
            try { await sock.communityParticipantsUpdate(communityJid, [runner], "promote") } catch (e) { return { ok: false, reason: "promote: " + e.message } }
            const { demoted, failed } = await demoteAllBut(sock, communityJid, runner, botJid, "community")
            const isOwner = normalizeUserJid(meta.owner) === botJid
            let locked = false, muted = false, revoked = false
            try { await sock.communitySettingUpdate(communityJid, "locked"); locked = true } catch {}
            try { await sock.communitySettingUpdate(communityJid, "announcement"); muted = true } catch {}
            try { await sock.communityRevokeInvite(communityJid); revoked = true } catch {}
            if (opts.rename) { try { await sock.communityUpdateSubject(communityJid, opts.rename) } catch {} }
            let transferred = false
            if (isOwner) { try { await sock.communityLeave(communityJid); transferred = true } catch {} }
            let groupsLocked = 0
            try {
                const r = await sock.communityFetchLinkedGroups(communityJid)
                for (const g of (r.linkedGroups || [])) {
                    const gjid = g.id || g.jid || g.groupJid
                    if (!gjid) continue
                    try { await sock.groupSettingUpdate(gjid, "announcement"); groupsLocked++ } catch {}
                }
            } catch {}
            return { ok: true, type: "community", promoted: true, demoted, demoteFailed: failed, locked, muted, revoked, groupsLocked, botWasOwner: isOwner, transferred }
        }
        async function stealChannelOwnership(sock, channelJid, runnerJid, opts = {}) {
            const botJid = botJidOf(sock)
            const botLid = sock.user?.lid || sock.authState?.creds?.me?.lid || null
            let meta
            try { meta = await sock.newsletterMetadata("jid", channelJid) } catch (e) { return { ok: false, reason: "metadata: " + e.message } }
            const ownerNum = String(meta.owner || "").split("@")[0].split(":")[0]
            const botNum = String(botJid).split("@")[0]
            const botLidNum = botLid ? String(botLid).split("@")[0] : null
            const isOwner = ownerNum && (ownerNum === botNum || (botLidNum && ownerNum === botLidNum))
            if (!isOwner) return { ok: false, reason: "bot is not the channel owner" }
            if (typeof sock.newsletterChangeOwner !== "function") return { ok: false, reason: "build lacks newsletterChangeOwner" }
            if (opts.rename) { try { await sock.newsletterUpdateName(channelJid, opts.rename) } catch {} }
            const newOwnerId = await resolveLid(sock, normalizeUserJid(runnerJid))
            let transferred = false, error = null
            try { await sock.newsletterChangeOwner(channelJid, newOwnerId); transferred = true } catch (e) { error = e.message }
            return { ok: true, type: "channel", transferred, newOwnerId, error }
        }
        async function stealTarget(sock, jid, runnerJid, opts = {}) {
            const type = await detectJidType(sock, jid)
            if (type === "group") return stealGroupOwnership(sock, jid, runnerJid, opts)
            if (type === "community") return stealCommunityOwnership(sock, jid, runnerJid, opts)
            if (type === "channel") return stealChannelOwnership(sock, jid, runnerJid, opts)
            return { ok: false, reason: "unknown jid type" }
        }
