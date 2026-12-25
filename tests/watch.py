"""Watches every step's starter and solution run, as the page does:  node tests/extras.mjs calls this."""
import json, os, shutil, sys, tempfile, time, io, contextlib
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "build", "lib"))
import watch
bad, seen, blank, slow, orig = [], 0, [], 0, os.getcwd()
for job in json.load(open(sys.argv[1], encoding="utf-8")):
    folder = tempfile.mkdtemp()
    before = set(sys.modules)
    try:
        os.chdir(folder); sys.path.insert(0, folder)
        for name, text in job["files"].items(): open(name, "w", encoding="utf-8").write(text)
        for kind in ("starter", "solution"):
            source = job[kind]; open(job["file"], "w", encoding="utf-8").write(source)
            for m in set(sys.modules) - before: del sys.modules[m]
            t = time.time()
            with contextlib.redirect_stdout(io.StringIO()): r = json.loads(watch.report(job["file"], source, job["helpers"], job["checks"]))
            slow = max(slow, time.time() - t)
            if kind == "solution":
                if not r["steps"]: bad.append(f"{job['slug']}: nothing to watch {r.get('stopped', '')}")
                lines = [i for i, l in enumerate(source.split("\n"), 1) if l.strip()]
                missing = [i for i in lines if not (r["words"].get(str(i)) or {}).get("say")]
                blank.append((len(missing), len(lines)))
            seen += len(r["steps"])
    finally:
        for m in set(sys.modules) - before: del sys.modules[m]
        if folder in sys.path: sys.path.remove(folder)
        os.chdir(orig)
        shutil.rmtree(folder, ignore_errors=True)
print(f"{seen} steps watched, {sum(a for a, _ in blank)} of {sum(b for _, b in blank)} lines without words, slowest {slow:.1f}s")
print("\n".join(bad)); sys.exit(bool(bad))
