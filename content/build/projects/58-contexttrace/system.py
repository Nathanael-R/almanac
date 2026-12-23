"""ContextTrace, assembled from the files in this project: yours where you have built them, the finished version elsewhere."""
import time, view


def ask(question, owner="acme"):
    trace, step = [], None
    def timed(node, file, fn, note=lambda r: ""):
        nonlocal step
        step = (node, file)
        t = time.perf_counter(); r = fn()
        trace.append({"node": node, "ms": round((time.perf_counter() - t) * 1000, 1), "note": note(r)})
        return r
    try:
        import toolkit
        question = question.strip()
        if not question:
            return {"trace": [], "answer": "Ask a question first.", "sources": [], "state": "idle"}
        cs = timed("chunk", "sections.py", toolkit.chunks_of, lambda r: f"{len(r)} chunks from {len(toolkit.DOCS)} documents")
        from tenancy import visible
        mine = timed("guard", "tenancy.py", lambda: visible(cs, {"tenant": owner}), lambda r: f"{len(cs) - len(r)} chunks belong to others or are out of date")
        from vector_search import search
        from keyword_search import keyword_search
        from fusion import fuse
        def find():
            a = [r["id"] for r in search(toolkit.embed(question), mine, 8)]
            b = [r["id"] for r in keyword_search(question, mine, 8)]
            byid = {c["id"]: c for c in mine}
            return [byid[i] for i, _ in fuse([a, b])]
        found = timed("search", "fusion.py", find, lambda r: f"{len(r)} candidates")
        from rerank import rerank
        kept = timed("rerank", "rerank.py", lambda: rerank(question, found, 3), lambda r: "best score " + (f"{r[0]['score']:.2f}" if r else "none"))
        from abstention import decide
        choice = timed("decide", "abstention.py", lambda: decide([r["score"] for r in kept]), str)
        sources = [{"id": r["id"], "content": r["content"], "score": round(r["score"], 2)} for r in kept]
        if choice != "answer":
            return {"trace": trace, "answer": "I could not find that in the documents.", "sources": sources, "state": "abstained"}
        from prompts import build_prompt
        prompt = timed("prompt", "prompts.py", lambda: build_prompt(question, kept), lambda r: f"{len(r.split())} words")
        text = timed("model", "toolkit.py", lambda: toolkit.model(prompt), lambda r: f"{len(r.split())} words back")
        from citations import check_citations
        problems = timed("check", "citations.py", lambda: check_citations(text, kept), lambda r: "every citation holds" if not r else "; ".join(r))
        if "NOT FOUND" in text or problems:
            return {"trace": trace, "answer": "I could not find that in the documents.", "sources": sources, "state": "abstained"}
        return {"trace": trace, "answer": text, "sources": sources, "state": "answered"}
    except Exception as e:
        return {"trace": trace + [{"node": step[0] if step else "", "ms": 0, "note": f"{type(e).__name__}: {e}", "bad": True}], "answer": f"{step[1] if step else 'The project'} stopped with {type(e).__name__}: {e}", "sources": [], "state": "broken"}
