"""Runs ContextTrace on this computer:  python serve.py    The exam:  python serve.py exam"""
import sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import toolkit
from api import Service, respond
from examboard import examine
from gate import check_release
from indexer import work_once
from intake import upload
from pipeline import Pipeline
from store import Store

PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ContextTrace</title>
<style>body{font:17px/1.5 system-ui;max-width:44rem;margin:2rem auto;padding:0 1rem;color:#1b2430}input,button{font:inherit;padding:.5rem .7rem}form{display:flex;gap:.5rem}form input{flex:1;min-width:0}
li{margin:.4rem 0}small{color:#5b6675}.a{border-left:4px solid #2b6a4d;padding:.2rem 1rem;margin:1.2rem 0}.no{border-color:#b3541e}</style>
<h1>ContextTrace</h1><form id="f"><input id="q" aria-label="Your question" placeholder="How many vacation days do employees get?"><button>Ask</button></form><div id="out" aria-live="polite"></div>
<h2>Documents</h2><ul id="docs"></ul><label>Add a .txt file <input type="file" id="file" accept=".txt"></label><p id="note" role="status"></p>
<script>
const $=i=>document.getElementById(i),T='t-acme',call=(m,p,b)=>fetch(p,{method:m,body:b,headers:{authorization:'Bearer '+T}});
const el=(t,x)=>{const e=document.createElement(t);e.textContent=x;return e};
async function docs(){const r=await call('GET','/documents');if(!r.ok)return;const d=await r.json();$('docs').replaceChildren(...d.map(x=>{const li=el('li',x.filename+' '),b=el('button','Delete');li.append(el('small',x.error||x.status),' ',b);b.onclick=async()=>{await call('DELETE','/documents/'+x.id);docs()};return li}));if(d.some(x=>x.status==='pending'||x.status==='processing'))setTimeout(docs,1500)}
$('f').onsubmit=async e=>{e.preventDefault();const r=await call('POST','/ask',JSON.stringify({question:$('q').value||$('q').placeholder})),j=await r.json(),d=el('div','');d.className='a'+(j.state==='answered'?'':' no');d.append(el('p',j.answer||j.detail));(j.sources||[]).forEach((s,i)=>{const x=el('details','');x.append(el('summary',`[${i+1}] ${s.file}, score ${s.score}`),el('p',s.content));d.append(x)});if(j.state)d.append(el('small',`${j.state}, ${j.ms} ms, $${j.cost.toFixed(5)}${j.cached?', from the cache':''}`));$('out').replaceChildren(d)};
$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;const r=await call('POST','/documents?name='+encodeURIComponent(f.name),f),j=await r.json();$('note').textContent=j.detail||(r.status===200?'You already have this file.':'Uploaded.');docs()};docs();
</script></html>"""


def embed_batch(texts):
    return [toolkit.embed(t) for t in texts]


def build(path):
    store = Store(path)
    return store, Pipeline(store, toolkit.embed, toolkit.model, time.time)


def seed(store):
    for d in toolkit.DOCS:
        if d["current"]:
            upload(store, d["owner"], d["id"] + ".txt", d["text"].encode(), time.time())


def exam():
    store, pipeline = build(":memory:")
    seed(store)
    while work_once(store, "exam", time.time, embed_batch) != "idle":
        pass
    result = examine(lambda q: pipeline.ask("acme", q), toolkit.QUESTIONS, ["Globex"])
    ok, reasons = check_release({}, result)
    print(result, "\nMay go out." if ok else "\nStopped: " + "; ".join(reasons))
    sys.exit(0 if ok else 1)


def main(port=8090):
    store, pipeline = build("contexttrace.db")
    if not store.rows("SELECT 1 FROM documents LIMIT 1"):
        seed(store)
    service = Service(store, pipeline, {"t-acme": "acme", "t-globex": "globex"}, time.time, PAGE)

    def worker():
        while True:
            if work_once(store, "worker-1", time.time, embed_batch) == "idle":
                time.sleep(0.5)
    threading.Thread(target=worker, daemon=True).start()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _go(self):
            raw = self.rfile.read(min(int(self.headers.get("content-length") or 0), 2_000_000))
            status, kind, body = respond(service, self.command, self.path, {k.lower(): v for k, v in self.headers.items()}, raw)
            self.send_response(status); self.send_header("content-type", kind); self.send_header("content-length", str(len(body))); self.end_headers()
            self.wfile.write(body)
        do_GET = do_POST = do_DELETE = _go

    print(f"ContextTrace is on http://localhost:{port}   The demo tokens are t-acme and t-globex", flush=True)
    try:
        ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    exam() if sys.argv[1:] == ["exam"] else main(int(sys.argv[1]) if len(sys.argv) > 1 else 8090)
