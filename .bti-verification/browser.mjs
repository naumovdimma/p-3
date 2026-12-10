import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
const mode=process.argv[2], tag=process.argv[3]||'before';
const root='../.bti-verification';
const child=spawn('/opt/playwright-browsers/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell',['--no-sandbox','--remote-debugging-port=19323','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try {
let tabs;
for(let i=0;i<30;i++){try{tabs=await (await fetch('http://localhost:19323/json')).json();break}catch{await sleep(150)}}
if(!tabs)throw Error('Chromium did not start');
const ws=new WebSocket(tabs[0].webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let id=0; const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const resolve=pending.get(m.id);pending.delete(m.id);resolve(m)}};
const call=async(method,params={})=>{const n=++id;const p=new Promise(r=>pending.set(n,r));ws.send(JSON.stringify({id:n,method,params}));const m=await p;if(m.error)throw Error(JSON.stringify(m.error));return m.result};
const url=process.env.BTI_PREVIEW||'http://localhost:8080';
await call('Page.navigate',{url});await sleep(1200);
const bytes=(await fs.readFile(`${root}/sviblovo.pdf`)).toString('base64');
const draft=mode==='export'?await fs.readFile(`${root}/${tag}.json`,'utf8'):'null';
if(mode==='ui') {
const evaluate=async(expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||JSON.stringify(r.exceptionDetails));return r.result.value};
await call('Page.navigate',{url:`${url}/login`});
for(let i=0;i<35&&!await evaluate(`!!document.querySelector('#password')`);i++)await sleep(300);
await evaluate(`(()=>{const fields=[['input[autocomplete="username"]','qa_bti_sviblovo_20261210'],['#password',${JSON.stringify(process.env.BTI_QA_PASSWORD)}]];for(const [sel,val] of fields){const el=document.querySelector(sel); if(!el)throw Error('login input unavailable: '+sel); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,val); el.dispatchEvent(new Event('input',{bubbles:true}));} })()`);
await sleep(350);await evaluate(`document.querySelector('button[type="submit"]').click()`);
for(let i=0;i<40 && await evaluate(`location.pathname==='/login'`);i++)await sleep(250);
if(await evaluate(`location.pathname==='/login'`))throw Error('login did not complete');
await call('Page.navigate',{url:`${url}/bti-plans`});
for(let i=0;i<30&&!await evaluate(`!!document.querySelector('input[type=file]')`);i++)await sleep(250);
await evaluate(`(()=>{const input=document.querySelector('input[type=file]');if(!input)throw Error('BTI upload unavailable');const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob('${bytes}'),c=>c.charCodeAt(0))],'sviblovo.pdf',{type:'application/pdf'}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
let ready=false;
for(let i=0;i<210;i++){const state=await evaluate(`({ok:!!document.querySelector('canvas[aria-label="Векторный план"]'),error:document.querySelector('[role=alert]')?.textContent})`);if(state.error)throw Error(state.error);if(state.ok){ready=true;break}await sleep(1000)}
if(!ready)throw Error('draft not ready');
await evaluate(`(()=>{const original=URL.createObjectURL;URL.createObjectURL=(blob)=>{if(blob.type==='application/dxf')blob.text().then(text=>window.__btiDownloaded=text);return original(blob)};[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Скачать DXF')).click();})()`);
for(let i=0;i<30&&!await evaluate(`!!window.__btiDownloaded`);i++)await sleep(250);
const dxf=await evaluate(`window.__btiDownloaded`);if(!dxf)throw Error('download unavailable');
await fs.writeFile(`${root}/Sviblovo-preview.dxf`,dxf);
await fs.writeFile(`${root}/preview.png`,Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'));
await evaluate(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Подложка')).click()`);
if(!await evaluate(`!!document.querySelector('img[alt="Исходный скан плана"]')`))throw Error('scan toggle unavailable');
console.log('Preview: signed in, Gateway result displayed, DXF downloaded, original scan toggle works');ws.close();
} else {
const expression=`(async()=>{
const {openPdf}=await import('/src/lib/bti-scan-pdf.ts');
const {detectPlanWalls}=await import('/src/lib/bti-vectorize.ts');
const {makePlanDxf,distance}=await import('/src/lib/bti-plan.ts');
const pdf=await openPdf(new File([Uint8Array.from(atob('${bytes}'),c=>c.charCodeAt(0))],'sviblovo.pdf',{type:'application/pdf'}));
const canvas=await pdf.render(1);pdf.dispose();
const walls=detectPlanWalls(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height));
const {makeAgentDraft}=await import('/src/lib/bti-agent.ts');
let payload;
const reply=${draft};
const original=window.fetch;
window.fetch=async(url,init)=>{
 if(String(url).includes('/api/bti-draft')){
  if(init?.body)payload=JSON.parse(init.body);
  throw new Error('BTI capture');
 }
 return original(url,init);
};
if('${mode}'==='capture') {
 const ac=new AbortController(); const p=makeAgentDraft(canvas,walls,ac.signal).catch(()=>{});
 for(let i=0;i<30&&!payload;i++)await new Promise(r=>setTimeout(r,100));
 ac.abort(); await p;
 if(!payload)throw Error('no payload');
 return {payload,scan:canvas.toDataURL('image/png')};
}
const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
const {cleanDraft}=await import('/src/lib/bti-draft-cleanup.ts');
const cleaned=cleanDraft(pixels,reply);
let plan;
if('${tag}'==='before'){
 const {redrawScan}=await import('/src/lib/bti-redraw.ts');
 const b=cleaned.drawing, pad=Math.round(Math.min(canvas.width,canvas.height)*0.015);
 const r=b?{x:Math.max(0,b.x-pad),y:Math.max(0,b.y-pad),width:Math.min(canvas.width,b.x+b.width+pad)-Math.max(0,b.x-pad),height:Math.min(canvas.height,b.y+b.height+pad)-Math.max(0,b.y-pad)}:null;
 plan=redrawScan(pixels,cleaned.texts??[],r);
}else { const {makeCadPlan}=await import('/src/lib/bti-cad.ts'); plan=makeCadPlan(cleaned); }
const c=cleaned.calibration;
return {dxf:makePlanDxf({walls:cleaned.walls,routes:[]},c?c.millimeters/distance(...c.points):null,canvas.height,plan),stats:{walls:cleaned.walls.length,texts:cleaned.texts?.length,dimensions:[canvas.width,canvas.height]}};
})()`;
const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||JSON.stringify(result.exceptionDetails));
const value=result.result.value;
if(mode==='capture'){await fs.writeFile(`${root}/${tag}.input.json`,JSON.stringify(value.payload));await fs.writeFile(`${root}/scan.png`,Buffer.from(value.scan.split(',')[1],'base64'));console.log('payload',value.payload.width,value.payload.height,value.payload.walls.length)}
else {await fs.writeFile(`${root}/Sviblovo-${tag}.dxf`,value.dxf);console.log(value.stats)}
ws.close();
}}finally{child.kill()}
