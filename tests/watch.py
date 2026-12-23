"""Watches every step's starter and solution run, as the page does:  node tests/extras.mjs calls this."""
import json, os, sys, tempfile, time, io, contextlib
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "build", "lib"))
import watch
bad, seen, blank, slow = [], 0, [], 0
for job in json.load(open(sys.argv[1], encoding="utf-8")):
    folder = tempfile.mkdtemp(); os.chdir(folder); sys.path.insert(0, folder)
    before = set(sys.modules)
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
    for m in set(sys.modules) - before: del sys.modules[m]
    sys.path.remove(folder)
print(f"{seen} steps watched, {sum(a for a, _ in blank)} of {sum(b for _, b in blank)} lines without words, slowest {slow:.1f}s")
print("\n".join(bad)); sys.exit(bool(bad))
