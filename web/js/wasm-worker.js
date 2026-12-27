// Whist — Dedicated Web Worker hosting the Go WebAssembly engine (whist.wasm)
/* global Go, importScripts, whistCall */

let ready = false;
let initError = null;
const pendingQueue = [];

async function bootWasm() {
  try {
    importScripts('../wasm_exec.js');
    const go = new Go();

    let result;
    const wasmUrl = '../whist.wasm';
    if (typeof WebAssembly.instantiateStreaming === 'function') {
      try {
        const resp = await fetch(wasmUrl);
        if (!resp.ok) throw new Error('Failed to fetch whist.wasm: HTTP ' + resp.status);
        const contentType = resp.headers.get('content-type') || '';
        if (contentType.includes('application/wasm')) {
          result = await WebAssembly.instantiateStreaming(resp, go.importObject);
        } else {
          const buf = await resp.arrayBuffer();
          result = await WebAssembly.instantiate(buf, go.importObject);
        }
      } catch (_streamErr) {
        const resp = await fetch(wasmUrl);
        const buf = await resp.arrayBuffer();
        result = await WebAssembly.instantiate(buf, go.importObject);
      }
    } else {
      const resp = await fetch(wasmUrl);
      const buf = await resp.arrayBuffer();
      result = await WebAssembly.instantiate(buf, go.importObject);
    }

    go.run(result.instance).catch((err) => {
      self.postMessage({ type: 'fatal', error: String(err) });
    });

    const start = performance.now();
    while (!self.whistReady && performance.now() - start < 5000) {
      await new Promise((r) => setTimeout(r, 10));
    }
    if (!self.whistReady) {
      throw new Error('Go WASM engine timed out during initialization');
    }

    ready = true;
    self.postMessage({ type: 'ready' });
    while (pendingQueue.length > 0) {
      handleRequest(pendingQueue.shift());
    }
  } catch (err) {
    initError = err && err.message ? err.message : String(err);
    self.postMessage({ type: 'fatal', error: initError });
    while (pendingQueue.length > 0) {
      const item = pendingQueue.shift();
      self.postMessage({ id: item.id, resp: { ok: false, error: initError }, elapsedMs: 0 });
    }
  }
}

function handleRequest(msg) {
  const { id, req } = msg;
  const t0 = performance.now();
  try {
    const raw = whistCall(JSON.stringify(req));
    const resp = JSON.parse(raw);
    self.postMessage({ id, resp, elapsedMs: Math.round(performance.now() - t0) });
  } catch (err) {
    self.postMessage({
      id,
      resp: { ok: false, error: err && err.message ? err.message : String(err) },
      elapsedMs: Math.round(performance.now() - t0),
    });
  }
}

self.onmessage = function (e) {
  const msg = e.data;
  if (initError) {
    self.postMessage({ id: msg.id, resp: { ok: false, error: initError }, elapsedMs: 0 });
    return;
  }
  if (!ready) {
    pendingQueue.push(msg);
    return;
  }
  handleRequest(msg);
};

bootWasm();
