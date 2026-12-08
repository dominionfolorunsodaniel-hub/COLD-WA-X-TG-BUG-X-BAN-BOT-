#!/usr/bin/env python3
import os, sys, time, shutil, subprocess

DANIEL = "daniel.js"
if not os.path.exists(DANIEL):
    print("[X] daniel.js not found"); sys.exit(1)

stamp = int(time.time())
backup = f"daniel.js.pre-exports2-{stamp}"
shutil.copy(DANIEL, backup)
src = open(DANIEL, "r", encoding="utf-8").read()

if "// END-OF-FILE EXPORT MERGE (injected)" in src:
    print("[SKIP] merge already appended at EOF"); sys.exit(0)

if "_PX_HELPERS" not in src:
    print("[X] _PX_HELPERS missing — helpers block gone, aborting"); sys.exit(2)

src = src.rstrip() + "\n\n// END-OF-FILE EXPORT MERGE (injected)\ntry { const _h = _PX_HELPERS; if (typeof module.exports === 'function') { for (const k of Object.keys(_h)) module.exports[k] = _h[k]; } } catch (e) { console.error('[EXPORT MERGE]', e.message); }\n"

checkfile = DANIEL + ".check.js"
open(checkfile, "w", encoding="utf-8").write(src)
try:
    r = subprocess.run(["node", "--check", checkfile], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        print("[X] SYNTAX ERROR — reverting"); print(r.stderr); os.remove(checkfile); sys.exit(3)
    print("[OK] syntax check passed")
finally:
    if os.path.exists(checkfile): os.remove(checkfile)

open(DANIEL, "w", encoding="utf-8").write(src)
print(f"[DONE] EOF merge appended. backup: {backup}")
