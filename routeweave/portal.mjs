import {REGIONS,DEFAULT_REGION} from './regions.mjs';
import {CALLERS} from './callers.mjs';
import {exampleRequest,parseRequest,canonicalPublicRequest,previewHref,createPlaygroundExecutor} from './portal-model.mjs';
import {addTrace} from './trace-store.mjs';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const fmt=n=>n.toLocaleString('en-US');
const json=v=>JSON.stringify(v,null,2);
const execute=createPlaygroundExecutor();
let busy=false,latest=null;
const action=$('actionSelect'),region=$('exampleRegion');
const editorHost=$('requestEditor'),preview=$('requestPreview'),editButton=$('editRequest');
let requestText='',editor=null;
for(const r of REGIONS){const o=el('option',r.name);o.value=r.id;region.append(o);}
region.value=DEFAULT_REGION;
$('serviceRegionCount').textContent=fmt(REGIONS.length);
$('serviceNodeCount').textContent=fmt(REGIONS.reduce((n,r)=>n+r.nodes,0));
$('serviceStartCount').textContent=fmt(REGIONS.reduce((n,r)=>n+r.publicIds.length,0));
$('networkIdentifier').textContent=location.origin+'/routeweave';
$('runweaveLink').href=CALLERS[0];
function link(text,href){const a=el('a',text);a.href=href;return a;}
function metrics(items,cls){
 const dl=el('dl',undefined,cls);
 for(const [label,value] of items){const d=el('div');d.append(el('dt',label),el('dd',String(value)));dl.append(d);}
 return dl;
}
for(const r of REGIONS){
 const card=el('article',undefined,'region-data-card');card.append(el('h3',r.name),el('p',r.coverage,'region-scope'));
 card.append(metrics([['Graph nodes',fmt(r.nodes)],['Public starts',fmt(r.publicIds.length)],['Graph file',(r.bytes/1e6).toFixed(2)+' MB'],['Directed edges',fmt(r.edges)]]));
 card.append(el('code',r.graphVersion));
 const links=el('div',undefined,'region-data-links');links.append(link('Database','./'+r.binary),link('Metadata','./'+r.meta),link('Sources','./'+r.sources));card.append(links);
 const tryButton=el('button','Try coverage →','portal-text');tryButton.type='button';
 tryButton.dataset.region=r.id;tryButton.onclick=()=>choose('get_coverage',r.id);card.append(tryButton);$('regionCards').append(card);
}
function state(next,label,message){
 $('playground').dataset.state=next;$('responseLabel').textContent=label;$('playgroundStatus').textContent=message;
}
function clearResponse(message='Ready to execute a request.'){
 latest=null;$('responseJSON').textContent='No response yet.';$('responseSummary').replaceChildren();$('responseSummary').hidden=true;
 $('copyResponse').disabled=true;$('copyStatus').textContent='';$('previewRequest').hidden=true;$('previewNote').hidden=true;
 $('previewRequest').href='./preview.html';state('idle','Not executed',message);
}
function renderRequest(){
 if(editor)editor.value=requestText;
 else preview.textContent=requestText;
}
function loadExample(){
 requestText=json(exampleRequest(action.value,region.value));renderRequest();clearResponse();
}
// Samples are executable immediately; the JSON editor only exists when the
// visitor asks to edit raw arguments. It is not a chat input on the cold portal.
function toggleEditor(){
 if(busy)return;
 if(editor){
  requestText=editor.value;
  editor=null;renderRequest();editorHost.replaceChildren(preview);
  editButton.textContent='Edit JSON';editButton.setAttribute('aria-expanded','false');
  editButton.focus();
 }else{
  editor=el('textarea',undefined,'json-editor');editor.id='requestJSON';
  for(const [key,value] of Object.entries({spellcheck:'false',autocomplete:'off',autocapitalize:'off',maxlength:'4096',rows:'12','aria-labelledby':'argumentsLabel','aria-describedby':'requestHelp'}))editor.setAttribute(key,value);
  const field=editor;
  field.oninput=()=>{if(editor!==field)return;requestText=field.value;clearResponse('Request changed. Execute to get a new response.');};
  renderRequest();editorHost.replaceChildren(editor);
  editButton.textContent='Done editing';editButton.setAttribute('aria-expanded','true');
  editor.focus();
 }
}
editButton.onclick=toggleEditor;
function choose(name,regionId=region.value){
 if(busy)return;action.value=name;region.value=regionId;loadExample();
 $('playgroundHeading').focus({preventScroll:true});$('playground').scrollIntoView({block:'start'});
}
for(const b of document.querySelectorAll('[data-action]'))b.addEventListener('click',()=>choose(b.dataset.action));
$('resetExample').onclick=loadExample;action.onchange=loadExample;region.onchange=loadExample;
function disableForm(disabled){
 busy=disabled;
 for(const node of [action,region,...(editor?[editor]:[]),editButton,$('resetExample'),$('executeAction'),...document.querySelectorAll('[data-action],[data-region]')])node.disabled=disabled;
 $('playgroundForm').setAttribute('aria-busy',String(disabled));
}
function table(head,rows){
 const sc=el('div',undefined,'result-scroll'),t=el('table',undefined,'result-table'),th=el('thead'),tr=el('tr');
 for(const name of head)tr.append(el('th',name));
 th.append(tr);t.append(th);
 const body=el('tbody');for(const row of rows){const line=el('tr');for(const value of row)line.append(el('td',String(value)));body.append(line);}
 t.append(body);sc.append(t);return sc;
}
function renderSummary(name,result){
 const target=$('responseSummary');target.replaceChildren();
 if(!result.ok)return;
 target.hidden=false;
 if(name==='get_coverage'){
  target.append(metrics([['Graph nodes',fmt(result.nodes)],['Public starts',fmt(result.publicStarts.length)],['Directed edges',fmt(result.edges)]],'response-metrics'));
  target.append(el('p',result.region+' · '+result.graphVersion));
  target.append(el('p','Available public start IDs: '+result.publicStarts.map(s=>s.id).join(', ')));
 }else{
  target.append(metrics([['Routes',result.routeCount],['Target',result.targetKm.toFixed(3)+' km'],['Worker compute',result.computeMs+' ms']],'response-metrics'));
  if(result.routes.length){
   target.append(table(['Route','Distance','Moving min','Ascent','Signals','Repeat','Overlap'],result.routes.map(r=>[r.id,r.km.toFixed(3)+' km',r.minutes.toFixed(2),r.ascentM+' m',r.mappedSignals,r.repeatedPercent+'%',r.overlapPercent+'%'])));
   target.append(el('p','PASS · '+result.checks.scope,'validation-note'));
  }else target.append(el('p','No feasible loop met the current constraints. Try another valid public start or workout.'));
  target.append(el('p',result.region+' · '+result.graphVersion));
  if(result.requested){
   try{$('previewRequest').href=previewHref(result.requested);$('previewRequest').hidden=false;$('previewNote').hidden=false;}catch{}
  }
 }
 target.append(el('p','© OpenStreetMap contributors (ODbL) · USGS 3DEP'));
}
function receipt(name,args,result,elapsedMs){
 // Only persist a canonical public tuple and real route result; malformed input
 // is shown in the editor but never saved to the trace or exported.
 const row={kind:'action',channel:'Local API playground',origin:location.origin,action:name,status:result.ok?'received':'refused',elapsedMs};
 if(name==='generate_loops'&&result.ok){row.args=canonicalPublicRequest(args);if(!Object.hasOwn(args,'regionId'))delete row.args.regionId;row.result=result;}
 if(name==='get_coverage'&&result.ok){row.args=Object.hasOwn(args,'regionId')?{regionId:result.regionId}:{};row.result=result;}
 addTrace(row);
}
$('playgroundForm').onsubmit=async event=>{
 event.preventDefault();if(busy)return;
 clearResponse();let args;
 if(editor)requestText=editor.value;
 try{args=parseRequest(requestText);}catch(e){state('invalid','Not executed',e.message);return;}
 const name=action.value,started=performance.now();
 disableForm(true);state('running','Executing','Running '+name+' locally…');
 try{
  const result=await execute(name,args),elapsed=Math.round(performance.now()-started);
  latest=json(result);$('responseJSON').textContent=latest;$('copyResponse').disabled=false;
  receipt(name,args,result,elapsed);
  const failedState=result.code?'refused':'error';
  state(result.ok?'success':failedState,result.ok?'Result received':failedState==='refused'?'Action refused':'Execution failed',result.ok?'Actual local action result · '+elapsed+' ms':(result.code?result.code+' · ':'')+(result.reason||'Action did not complete.'));
  renderSummary(name,result);
 }catch{
  state('error','Execution failed','The local action could not complete. Check the connection to this site and try again.');
 }finally{disableForm(false);}
};
async function copy(text,status){
 try{await navigator.clipboard.writeText(text);status.textContent='Copied.';}
 catch{status.textContent='Copy unavailable. Select the text and copy it manually.';}
}
$('copyResponse').onclick=()=>{if(latest!==null)copy(latest,$('copyStatus'));};
$('copyNetwork').onclick=()=>copy($('networkIdentifier').textContent,$('networkCopyStatus'));
loadExample();

// Trace remains an opt-in disclosure, including direct deep links.
const trace=$('execution-trace');
function revealTrace(){if(location.hash==='#execution-trace')trace.open=true;}
for(const a of document.querySelectorAll('a[href="#execution-trace"]'))a.addEventListener('click',()=>{trace.open=true;});
window.addEventListener('hashchange',revealTrace);revealTrace();
