import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {decodeGraph} from '../runweave/engine.mjs';import {getRegion} from '../runweave/regions.mjs';
test('main map retains graph arrays when worker receives a copied transfer buffer',async()=>{
 const r=getRegion('new-york'),meta=JSON.parse(await readFile(new URL('../runweave/'+r.meta,import.meta.url))),bytes=await readFile(new URL('../runweave/'+r.binary,import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 const graph=decodeGraph(meta,buffer),workerBuffer=buffer.slice(0);
 structuredClone(workerBuffer,{transfer:[workerBuffer]});
 assert.equal(workerBuffer.byteLength,0);assert.equal(graph.x.length,59362);assert.equal(buffer.byteLength,r.bytes);
 for(const site of ['runweave','routeweave'])assert.match(await readFile(new URL('../'+site+'/app.mjs',import.meta.url),'utf8'),/const workerBuffer=buffer\.slice\(0\)/);
});
