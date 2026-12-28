import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {dataAttribution as runAttribution} from '../runweave/route-contract.mjs';
import {dataAttribution as routeAttribution} from '../routeweave/route-contract.mjs';
import {REGIONS} from '../runweave/regions.mjs';
test('each published origin provides complete ODbL database/metadata/notice links',()=>{
 for(const site of ['runweave','routeweave']){
  const base=new URL('../'+site+'/',import.meta.url);
  const page=readFileSync(new URL('data/index.html',base),'utf8');
  const license=readFileSync(new URL('data/LICENSE.md',base),'utf8');
  assert.match(page,/OpenStreetMap contributors/);assert.match(page,/ODbL 1.0/);assert.match(license,/CC BY 4.0/);
  for(const r of REGIONS){
   for(const path of [r.binary,r.meta,r.sources]){
    assert(existsSync(new URL(path,base)));assert(page.includes(path.replace('data/','')));
   }
  }
  assert(!existsSync(new URL('runtime/generated/agent-runner.bundle.js',base)));
  assert(existsSync(new URL('LICENSE.txt',base)));assert(existsSync(new URL('NOTICE.txt',base)));
 }
});
test('machine-readable source attribution is region-specific on both sites',()=>{
 for(const r of REGIONS){
  for(const get of [runAttribution,routeAttribution]){
   const a=get(r.id);
   assert.equal(a.databaseLicense,'ODbL-1.0');assert.equal(a.roadData,'© OpenStreetMap contributors');
   assert(a.databaseUrl.endsWith(r.binary));assert(a.metadataUrl.endsWith(r.meta));
   assert.equal(a.copyrightUrl,'https://www.openstreetmap.org/copyright');
   assert.equal(a.terrain,'USGS 3DEP');
  }
 }
});
