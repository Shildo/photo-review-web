'use strict';
const IMAGE_EXTS=new Set(['jpg','jpeg','png','heic','webp','tif','tiff','bmp','gif']);
const $=id=>document.getElementById(id);
const input=$('folderInput'),manualInput=$('manualInput'),analyzeButton=$('analyze'),cancelButton=$('cancel'),progress=$('progress'),status=$('status');
let selectedFiles=[],images=[],pairs=[],unreadable=[],choices={},objectUrls=new Map(),storageKey='',activeController=null;
function relativePath(file){return file.webkitRelativePath||file.name}
function extension(file){return file.name.split('.').pop().toLowerCase()}
function pairKey(a,b){return [a.toLowerCase(),b.toLowerCase()].sort().join('|')}
function setStatus(text,done,total){status.textContent=text;if(Number.isFinite(done)&&Number.isFinite(total)){progress.hidden=false;progress.max=Math.max(1,total);progress.value=done}else if(done===null){progress.hidden=true}}
function yieldUi(){return new Promise(resolve=>setTimeout(resolve,0))}
function checkCancelled(signal){if(signal.aborted)throw new DOMException('Analysis stopped','AbortError')}
function noteUnreadable(file,error){if(unreadable.some(row=>row.Path===relativePath(file)))return;unreadable.push({Name:file.name,Path:relativePath(file),Bytes:file.size,Extension:'.'+extension(file),Error:String(error?.message||error||'Could not read file')})}
function shaHex(buffer){return [...new Uint8Array(buffer)].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function sha256(file){return shaHex(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))}
async function dHash(file){
 const bitmap=await createImageBitmap(file);
 try{const canvas=document.createElement('canvas');canvas.width=9;canvas.height=8;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,9,8);const pixels=ctx.getImageData(0,0,9,8).data;let hash=0n,bit=0n;for(let y=0;y<8;y++)for(let x=0;x<8;x++){const i=(y*9+x)*4,j=i+4;const a=(pixels[i]*299+pixels[i+1]*587+pixels[i+2]*114)/1000,b=(pixels[j]*299+pixels[j+1]*587+pixels[j+2]*114)/1000;if(a>b)hash|=1n<<bit;bit++}return hash}finally{bitmap.close()}
}
function distance(a,b){let x=a^b,n=0;while(x){n+=Number(x&1n);x>>=1n}return n}
function pair(a,b,type,dist=''){return{key:pairKey(a.path,b.path),a,b,type,distance:dist}}
async function analyze(){
 for(const url of objectUrls.values())URL.revokeObjectURL(url);objectUrls.clear();
 const files=selectedFiles.filter(f=>IMAGE_EXTS.has(extension(f))).sort((a,b)=>relativePath(a).localeCompare(relativePath(b),'en'));
 if(!files.length){setStatus('No supported images found in the selection.',null);return}
 if(!crypto?.subtle){setStatus('SHA-256 requires HTTPS. It is available automatically on the Vercel site.',null);return}
 const controller=new AbortController(),signal=controller.signal;activeController=controller;
 analyzeButton.disabled=true;input.disabled=true;manualInput.disabled=true;$('threshold').disabled=true;cancelButton.hidden=false;cancelButton.disabled=false;$('review').hidden=true;
 unreadable=[];choices={};pairs=[];images=files.map(file=>({file,path:relativePath(file),name:file.name,size:file.size,sha:null,hash:null,url:null}));
 const sizeGroups=new Map();for(const im of images){if(!sizeGroups.has(im.size))sizeGroups.set(im.size,[]);sizeGroups.get(im.size).push(im)}
 const repeated=images.filter(im=>sizeGroups.get(im.size).length>1);let processed=0;
 try{
  for(const im of repeated){checkCancelled(signal);try{im.sha=await sha256(im.file)}catch(e){if(signal.aborted)checkCancelled(signal);noteUnreadable(im.file,'SHA-256: '+(e.message||e))}checkCancelled(signal);processed++;setStatus('Checking exact duplicates: '+processed+' / '+repeated.length,processed,repeated.length);if(processed%8===0)await yieldUi()}
  const exactGroups=new Map();for(const im of images){checkCancelled(signal);if(!im.sha)continue;if(!exactGroups.has(im.sha))exactGroups.set(im.sha,[]);exactGroups.get(im.sha).push(im)}
  const exact=[];for(const group of exactGroups.values())if(group.length>1)for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++)exact.push(pair(group[i],group[j],'Identical (SHA-256)'));
  processed=0;const decodable=[];
  for(const im of images){checkCancelled(signal);try{im.hash=await dHash(im.file);decodable.push(im)}catch(e){if(signal.aborted)checkCancelled(signal);noteUnreadable(im.file,e)}checkCancelled(signal);processed++;setStatus('Preparing visual comparison: '+processed+' / '+images.length,processed,images.length);if(processed%8===0)await yieldUi()}
  const buckets=new Map();
  for(let i=0;i<decodable.length;i++){checkCancelled(signal);const h=decodable[i].hash;for(let band=0;band<8;band++){const k=band+':'+Number((h>>BigInt(band*8))&255n);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i)}if(i%256===0)await yieldUi()}
  let totalChecks=0;for(const bucket of buckets.values())totalChecks+=bucket.length*(bucket.length-1)/2;
  const threshold=Number($('threshold').value),seen=new Set(),similar=[];let checks=0,lastYield=0;
  for(const bucket of buckets.values()){for(let x=0;x<bucket.length;x++)for(let y=x+1;y<bucket.length;y++){
   let i=bucket[x],j=bucket[y];if(i>j)[i,j]=[j,i];const key=i+':'+j;checks++;
   if(!seen.has(key)){seen.add(key);const d=distance(decodable[i].hash,decodable[j].hash);if(d>0&&d<=threshold)similar.push(pair(decodable[i],decodable[j],'Similar (dHash)',d))}
   if(checks-lastYield>=5000){checkCancelled(signal);lastYield=checks;setStatus('Comparing visual candidates: '+checks.toLocaleString('en-US')+' / '+totalChecks.toLocaleString('en-US'),checks,totalChecks);await yieldUi()}
  }checkCancelled(signal)}
  checkCancelled(signal);pairs=[...exact,...similar];
  const top=files[0].webkitRelativePath?.split('/')[0]||files[0].name;storageKey='photo-review-web:v1:'+top+':'+files.length;
  try{choices=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{choices={}}
  buildRouteOptions();$('summaryText').textContent=files.length.toLocaleString('en-US')+' images selected · '+decodable.length.toLocaleString('en-US')+' readable · '+exact.length+' exact pairs · '+similar.length+' similar candidates · '+unreadable.length+' unreadable.';
  $('review').hidden=false;$('errorsExport').hidden=!unreadable.length;setStatus('Analysis complete. Your photos were not uploaded.',null);draw()
 }catch(e){if(e.name==='AbortError')setStatus('Analysis stopped. The current file operation has finished; no partial results were added. You can run it again.',null);else setStatus('Analysis could not be completed: '+(e.message||e),null)}
 finally{activeController=null;analyzeButton.disabled=false;input.disabled=false;manualInput.disabled=false;$('threshold').disabled=false;cancelButton.hidden=true;cancelButton.disabled=false}
}
function buildRouteOptions(){const select=$('route'),old=select.value;select.innerHTML='<option value="">Choose a folder to keep…</option>';const routes=new Set();for(const p of pairs)for(const im of [p.a,p.b]){const parts=im.path.split('/');for(let i=1;i<parts.length;i++)routes.add(parts.slice(0,i).join('/'))}for(const route of [...routes].sort((a,b)=>a.localeCompare(b,'en'))){const o=document.createElement('option');o.value=route;o.textContent=route;select.append(o)}if([...routes].has(old))select.value=old}
function stateLabel(d){return({pending:'Pending',A:'Keep A',B:'Keep B',both:'Keep both',discard:'Keep neither',none:'Not similar'})[d]||'Pending'}
function imageUrl(im){if(!objectUrls.has(im.path))objectUrls.set(im.path,URL.createObjectURL(im.file));return objectUrls.get(im.path)}
function side(which,im){return'<article class="side" data-side="'+which+'"><a href="'+imageUrl(im)+'" target="_blank" title="Open original image"><img loading="lazy" src="'+imageUrl(im)+'" alt="'+esc(im.name)+'" onerror="this.alt=\'Preview unavailable\'"></a><div class="filename">'+esc(im.name)+'</div><div class="path">'+esc(im.path)+'</div><div class="filesize">'+(im.size/1024).toFixed(0)+' KB</div></article>'}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function draw(){const root=$('cards');root.replaceChildren();const query=$('query').value.toLowerCase(),filter=$('filter').value,hide=$('hideDecided').checked;let shown=0;for(const p of pairs){const d=choices[p.key]||'pending';if(hide&&d!=='pending')continue;if(filter!=='all'&&filter!==d)continue;if(!(p.a.name+' '+p.a.path+' '+p.b.name+' '+p.b.path).toLowerCase().includes(query))continue;shown++;const card=document.createElement('section');card.className='card';card.dataset.decision=d;card.innerHTML='<div class="cardHead"><span>'+p.type+(p.distance!==''?' · distance '+p.distance+'/64':'')+'</span><span>'+stateLabel(d)+'</span></div><div class="pair">'+side('A',p.a)+side('B',p.b)+'</div><div class="actions"><button class="choice '+(d==='A'?'active':'')+'" data-choice="A">Keep A</button><button class="choice '+(d==='B'?'active':'')+'" data-choice="B">Keep B</button><button class="choice '+(d==='both'?'active':'')+'" data-choice="both">Keep both</button><button class="choice '+(d==='discard'?'active':'')+'" data-choice="discard">Keep neither</button><button class="choice '+(d==='none'?'active':'')+'" data-choice="none">Not similar</button><button class="choice" data-choice="pending">Clear decision</button></div>';for(const button of card.querySelectorAll('button.choice'))button.onclick=()=>{if(button.dataset.choice==='pending')delete choices[p.key];else choices[p.key]=button.dataset.choice;saveChoices();draw()};root.append(card)}$('count').textContent=shown.toLocaleString('en-US')+' / '+pairs.length.toLocaleString('en-US')+' pairs';if(!shown)root.innerHTML='<div class="empty">No pairs match these filters.</div>'}
function saveChoices(){try{localStorage.setItem(storageKey,JSON.stringify(choices));$('status').textContent='Decisions saved in this browser. Export the CSV for a separate backup.'}catch{$('status').textContent='This browser could not save the local state. Export the decisions CSV.'}}
function exportCsv(rows,name){const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)}
function parseCsv(text){const rows=[];let row=[],field='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c}else if(c==='"')quoted=true;else if(c===','){row.push(field);field=''}else if(c==='\n'){row.push(field);rows.push(row);row=[];field=''}else if(c!=='\r')field+=c}if(field||row.length){row.push(field);rows.push(row)}return rows}
function normalizeHeader(s){return s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function decisionValue(s){const v=String(s||'').trim().toLowerCase();return({a:'A',b:'B',both:'both',discard:'discard',none:'none','keep a':'A','keep b':'B','keep both':'both','keep neither':'discard','not similar':'none','conservar a':'A','conservar b':'B','conservar ambas':'both','no conservar ninguna':'discard','no son similares':'none'})[v]||''}
function acceptSelection(fileList){selectedFiles=[...fileList];$('selection').textContent=selectedFiles.length.toLocaleString('en-US')+' files selected.';analyzeButton.disabled=!selectedFiles.length;$('status').textContent=''}
input.onchange=()=>acceptSelection(input.files);manualInput.onchange=()=>acceptSelection(manualInput.files);
analyzeButton.onclick=analyze;
cancelButton.onclick=()=>{if(activeController){cancelButton.disabled=true;status.textContent='Stopping after the current file operation…';activeController.abort()}};
$('query').oninput=draw;$('filter').onchange=draw;$('hideDecided').onchange=draw;
$('bulkRoute').onclick=()=>{const route=$('route').value;if(!route){alert('Choose a folder first.');return}const within=path=>path===route||path.startsWith(route+'/'),plan=[];let both=0,overwrite=0;for(const p of pairs){const a=within(p.a.path),b=within(p.b.path);if(a&&b){both++;plan.push([p.key,'both'])}else if(a!==b)plan.push([p.key,a?'A':'B'])}for(const [key] of plan)if(choices[key])overwrite++;if(!plan.length){alert('There are no candidates in that folder.');return}if(!confirm('This will mark '+plan.length+' pairs to keep photos from this folder. '+both+' pairs will keep both. '+overwrite+' existing decisions will be replaced. This includes pairs hidden by filters. Continue?'))return;for(const [key,value] of plan)choices[key]=value;saveChoices();draw()};
$('export').onclick=()=>{const rows=[['Type','HashDistance','Decision','File A','Path A','File B','Path B']];for(const p of pairs){const d=choices[p.key];if(d)rows.push([p.type,p.distance,d,p.a.name,p.a.path,p.b.name,p.b.path])}exportCsv(rows,'photo_review_decisions.csv')};
$('errorsExport').onclick=()=>{const rows=[['Name','Path','Bytes','Extension','Error'],...unreadable.map(r=>[r.Name,r.Path,r.Bytes,r.Extension,r.Error])];exportCsv(rows,'unreadable_images.csv')};
$('importFile').onchange=async event=>{const file=event.target.files[0];if(!file)return;const rows=parseCsv((await file.text()).replace(/^\uFEFF/,''));if(rows.length<2){alert('This CSV contains no decisions.');return}const headers=rows[0].map(normalizeHeader),find=(...names)=>headers.findIndex(h=>names.includes(h)),ia=find('path a','patha','ruta a','rutaa'),ib=find('path b','pathb','ruta b','rutab'),id=find('decision');if(ia<0||ib<0||id<0){alert('Could not find the Decision, Path A, and Path B columns.');return}const candidates=new Map(pairs.map(p=>[p.key,p]));let count=0;for(const row of rows.slice(1)){const p=candidates.get(pairKey(row[ia],row[ib])),d=decisionValue(row[id]);if(p&&d){choices[p.key]=d;count++}}saveChoices();draw();alert('Imported '+count+' decisions that match pairs in this folder.')};
$('clear').onclick=()=>{if(!confirm('Clear all decisions for this session?'))return;choices={};try{localStorage.removeItem(storageKey)}catch{}draw();$('status').textContent='Decisions cleared.'};
window.addEventListener('beforeunload',()=>{for(const url of objectUrls.values())URL.revokeObjectURL(url)});
