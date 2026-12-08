#!/usr/bin/env python3
import os, sys, time, shutil, subprocess

FILE = "rentbot.js"
if not os.path.exists(FILE):
    print("[X] rentbot.js not found"); sys.exit(1)

stamp = int(time.time())
backup = f"rentbot.js.pre-socket-{stamp}"
shutil.copy(FILE, backup)
src = open(FILE, "r", encoding="utf-8").read()
orig = src
changes = []

# ===== 1) top-of-file require for the shared module =====
require_anchor = 'const { default: makeWASocket'
if require_anchor in src and "_PX_MODULE = require(" not in src:
    src = src.replace(require_anchor,
        'const _PX_MODULE = require("./daniel");\n' + require_anchor, 1)
    changes.append("require")
else:
    if "_PX_MODULE = require(" in src: print("[SKIP] require already present")
    else: print("[WARN] require anchor not found")

# ===== 2) socket options: agent + anti-ban flags =====
sock_anchor = '''const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: "silent" })
    });'''
sock_new = '''const _px = require("./daniel");
    const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: "silent" }),
        agent: (typeof _px.getProxyAgent === "function" ? _px.getProxyAgent() : null) || undefined,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        browser: ["Mac OS", "Chrome", "119.0.0"],
        generateHighQualityLinkPreview: false,
        defaultQueryTimeoutMs: 60000
    });

    // ===== ANTI-BAN SEND WRAPPER =====
    if (typeof sock.sendMessage === "function") {
        const _origSend = sock.sendMessage.bind(sock);
        sock.sendMessage = async function(jid, content, opts) {
            try {
                const w = _px.rateWait ? _px.rateWait() : 0;
                const h = _px.humanDelay ? _px.humanDelay(500, 2000) : 0;
                const total = w + h;
                if (total > 0) await new Promise(r => setTimeout(r, total));
            } catch (e) {}
            return _origSend(jid, content, opts);
        };
    }'''
if sock_anchor in src and "ANTI-BAN SEND WRAPPER" not in src:
    src = src.replace(sock_anchor, sock_new, 1)
    changes.append("socket")
else:
    if "ANTI-BAN SEND WRAPPER" in src: print("[SKIP] socket already patched")
    else:
        print("[X] socket anchor not matched — exact block not found. Head of match context:")
        idx = src.find("makeWASocket({")
        if idx > 0: print(repr(src[idx:idx+400]))

# ===== 3) rotate proxy on connection close =====
close_anchor = 'if (connection === "close") {'
close_new = '''if (connection === "close") {
            try {
                const _pxm = require("./daniel");
                const code = lastDisconnect?.error?.output?.statusCode;
                if ([401,403,428,503,500,502,504].includes(code) && typeof _pxm.rotateProxy === "function") {
                    _pxm.rotateProxy();
                    console.log("[PROXY] rotated due to disconnect code", code);
                }
            } catch (e) {}'''
if close_anchor in src and "[PROXY] rotated due to disconnect code" not in src:
    src = src.replace(close_anchor, close_new, 1)
    changes.append("rotate")
else:
    if "[PROXY] rotated due to disconnect code" in src: print("[SKIP] rotate already present")
    else: print("[WARN] rotate anchor not found")

if src == orig:
    print("[X] no changes — nothing patched"); sys.exit(2)

checkfile = FILE + ".check.js"
open(checkfile, "w", encoding="utf-8").write(src)
ok = False
try:
    r = subprocess.run(["node", "--check", checkfile], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        print("[X] SYNTAX ERROR — reverting"); print(r.stderr); os.remove(checkfile); sys.exit(3)
    print("[OK] syntax check passed"); ok = True
except FileNotFoundError:
    print("[WARN] node not in PATH"); ok = True
finally:
    if os.path.exists(checkfile): os.remove(checkfile)

if ok:
    open(FILE, "w", encoding="utf-8").write(src)
    print(f"[DONE] patched. backup: {backup}")
    print(f"[CHANGES] {', '.join(changes)}")
