// Test-only: use Node worker_threads with the production worker JS, replacing only
// Web Worker transport and file:// fetch. Not a browser/runtime/conformance test.
import {parentPort,workerData} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
globalThis.self=globalThis;
globalThis.postMessage=(msg,transfer)=>parentPort.postMessage(msg,transfer);
globalThis.fetch=async(url)=>new Response(await readFile(new URL(url)));
await import(workerData.url);
parentPort.on('message',data=>globalThis.onmessage({data}));
