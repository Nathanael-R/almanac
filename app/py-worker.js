import { loadPyodide, version } from '/vendor/pyodide/pyodide.mjs';
let current = 0;
const say = (kind, text) => postMessage({ id: current, kind, text });
const ready = loadPyodide({
  indexURL: '/vendor/pyodide/',
  packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`,
  stdout: (t) => say('out', t),
  stderr: (t) => say('err', t),
}).then((py) => { py.FS.mkdirTree('/project'); py.runPython('import sys\nsys.dont_write_bytecode = True\nsys.path.insert(0, "/project")'); return py; });
ready.then(() => postMessage({ kind: 'ready' }), (e) => postMessage({ kind: 'broken', text: String(e.message || e) }));

const tidy = (e) => {
  const lines = String(e.message || e).trim().split('\n').map((l) => l.replace('/project/', ''));
  const from = lines.findIndex((l) => l.includes('File "<exec>"'));
  return (from > 0 ? ['Traceback (most recent call last):', ...lines.slice(from)] : lines).join('\n');
};
onmessage = async ({ data: { id, code, checks, files, helpers, view } }) => {
  const py = await ready;
  current = id;
  const globals = py.toPy({ __name__: '__main__' });
  try {
    if (files) {
      for (const [name, text] of Object.entries(files)) py.FS.writeFile(`/project/${name}`, text);
      py.runPython(`import sys, importlib\nfor _n in ${JSON.stringify(Object.keys(files).map((f) => f.replace(/\.py$/, '')))}: sys.modules.pop(_n, None)\nimportlib.invalidate_caches()`);
    }
    await py.loadPackagesFromImports(code, { messageCallback: () => {} });
    postMessage({ id, kind: 'start' });
    await py.runPythonAsync(code, { globals });
    if (helpers) py.runPython(helpers, { globals });
  } catch (e) {
    postMessage({ id, kind: 'done', ok: false, text: tidy(e) });
    return;
  }
  const results = (checks || []).map(({ label, expr }) => {
    try { return { label, ok: Boolean(py.runPython(`bool(${expr})`, { globals })) }; } catch (e) { return { label, ok: false, why: tidy(e).split('\n').pop() }; }
  });
  const shown = view ? py.runPython('import view\nview._take()') : null;
  postMessage({ id, kind: 'done', ok: true, results, shown });
};
