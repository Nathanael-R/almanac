// Runs Python (Pyodide) and JavaScript in throwaway workers, so an endless loop can always be stopped.
let worker, readyResolve, ready, seq = 0, active = null;
function boot() {
  ready = new Promise((r) => { readyResolve = r; });
  worker = new Worker('/py-worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.kind === 'ready') return readyResolve(true);
    if (data.kind === 'broken') { readyResolve(false); worker = null; active?.finish({ ok: false, text: `Python could not start: ${data.text}` }); return; }
    if (!active || data.id !== active.id) return;
    if (data.kind === 'start') active.onStart(); else if (data.kind === 'done') active.finish(data); else active.onLine(data.kind, data.text);
  };
  worker.onerror = (e) => { readyResolve(false); worker = null; active?.finish({ ok: false, text: `Python could not start. ${e.message || ''}` }); };
}
export const isBusy = () => Boolean(active);
export function stop(reason = 'Stopped.') {
  if (!active) return;
  const a = active;
  if (a.lang === 'python') { worker?.terminate(); worker = null; } else a.js?.terminate();
  a.finish({ ok: false, text: reason });
}
export async function run(code, { lang = 'python', checks, files, helpers, view, onLine = () => {}, onState = () => {} } = {}) {
  if (active) return { ok: false, text: 'Something else is still running. Stop it first.' };
  let resolve;
  const result = new Promise((r) => { resolve = r; });
  let timer;
  const job = { id: ++seq, lang, onLine, finish(r) { clearTimeout(timer); if (active === job) active = null; resolve(r); } };
  active = job;
  const limit = (s = 30, why = 'Stopped after 30 seconds. Is there an endless loop?') => { clearTimeout(timer); timer = setTimeout(() => stop(why), s * 1000); };
  job.onStart = () => { if (active === job) limit(); };
  if (lang === 'python') {
    if (!worker) { onState('Starting Python…'); boot(); }
    const mine = worker;
    if (!(await ready) || active !== job) return result;
    onState('Running…');
    limit(120, 'A package took over two minutes to load. Check the connection and try again.');   // the 30 seconds begin when the code does
    mine.postMessage({ id: job.id, code, checks, files, helpers, view });
  } else {
    const src = `const show=(v)=>typeof v==='string'?v:v instanceof Error?String(v):JSON.stringify(v,null,2)??String(v);
for(const k of ['log','info','warn','error'])console[k]=(...a)=>postMessage({kind:k==='error'?'err':'out',text:a.map(show).join(' ')});
(async()=>{${code}\n})().then(()=>postMessage({kind:'done',ok:true}),e=>postMessage({kind:'done',ok:false,text:String(e&&e.stack||e)}));`;
    // Run inside an opaque-origin sandboxed iframe hosting a worker, so JS cannot reach Fieldbook APIs or IndexedDB.
    const frame = document.createElement('iframe');
    frame.sandbox = 'allow-scripts';
    frame.hidden = true;
    const token = String(job.id);
    const cleanup = () => { removeEventListener('message', onMsg); frame.remove(); };
    const onMsg = (e) => {
      if (e.source !== frame.contentWindow || e.data?.__fb !== token) return;
      if (e.data.kind === 'done') { cleanup(); job.finish(e.data); } else onLine(e.data.kind, e.data.text);
    };
    addEventListener('message', onMsg);
    job.js = { terminate: cleanup };
    const safeSrc = JSON.stringify(src).replace(/<\//g, '<\\/');
    frame.srcdoc = `<script>const u=URL.createObjectURL(new Blob([${safeSrc}],{type:'text/javascript'}));const w=new Worker(u);const send=(d)=>parent.postMessage({__fb:${JSON.stringify(token)},...d},'*');w.onmessage=({data})=>{if(data.kind==='done'){w.terminate();URL.revokeObjectURL(u);}send(data);};w.onerror=(e)=>{w.terminate();URL.revokeObjectURL(u);send({kind:'done',ok:false,text:e.message||'Error'});};<\/script>`;
    document.body.append(frame);
    onState('Running…');
    limit();
  }
  return result;
}
