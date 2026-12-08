#!/usr/bin/env python3
import os, sys, time, shutil, subprocess, re

DANIEL = "daniel.js"
if not os.path.exists(DANIEL):
    print("[X] daniel.js not found"); sys.exit(1)

stamp = int(time.time())
backup = f"daniel.js.pre-exports-{stamp}"
shutil.copy(DANIEL, backup)
src = open(DANIEL, "r", encoding="utf-8").read()

# Capture the helper export object I injected
m = re.search(r"module\.exports = (\{[^}]*getProxyAgent[^}]*\})", src, re.S)
if not m:
    print("[X] could not find injected helper exports — aborting"); sys.exit(2)
helper_exports = m.group(1)
print("[OK] found helper exports block")

# Remove that export line (keep helpers intact)
src = src.replace("module.exports = " + helper_exports, "const _PX_HELPERS = " + helper_exports, 1)

# Find the function-style export at the bottom
lines = src.split("\n")
fn_export_idx = None
for i in range(len(lines) - 1, -1, -1):
    if "module.exports" in lines[i] and "getProxyAgent" not in lines[i]:
        fn_export_idx = i
        break

if fn_export_idx is None:
    print("[X] no function-style export found at bottom — aborting"); sys.exit(3)
print(f"[OK] function export at line {fn_export_idx+1}: {lines[fn_export_idx].strip()}")

# Wrap: attach helpers onto the function export
orig_line = lines[fn_export_idx]
lines[fn_export_idx] = (
    orig_line + "\n"
    "// attach proxy/ban helpers onto the exported function (injected)\n"
    "try { const _f = module.exports; const _h = _PX_HELPERS; if (typeof _f === 'function') { for (const k of Object.keys(_h)) _f[k] = _h[k]; } else { module.exports = Object.assign({}, _f, _h); } } catch (e) { console.error('[EXPORT MERGE]', e.message); }"
)
src = "\n".join(lines)

checkfile = DANIEL + ".check.js"
open(checkfile, "w", encoding="utf-8").write(src)
try:
    r = subprocess.run(["node", "--check", checkfile], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        print("[X] SYNTAX ERROR — reverting"); print(r.stderr); os.remove(checkfile); sys.exit(4)
    print("[OK] syntax check passed")
finally:
    if os.path.exists(checkfile): os.remove(checkfile)

open(DANIEL, "w", encoding="utf-8").write(src)
print(f"[DONE] exports merged. backup: {backup}")
