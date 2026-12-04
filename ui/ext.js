/* Xyronix AI 2.1 — ext.js: motorlar (yerel/API), görüntü anlama, indirme yöneticisi, dosya çevirici, ses, tanılama. app.js'den sonra yüklenir ve işlevlerini geçersiz kılar. */
(function(){
const DL={},apiH={};let CORE=null,rec=null,fq=Promise.resolve(),curVision=false,hasKey={};
S.apis=S.apis||{};S.eng=S.eng||{t:'local'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fmtB=b=>b>=1073741824?(b/1073741824).toFixed(2)+' GB':(b/1048576).toFixed(1)+' MB';
const fmtT=s=>{if(!isFinite(s)||s<=0)return'—';s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),c=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(c).padStart(2,'0')};
const PROVS=[['openai','OpenAI','gpt-4o-mini'],['anthropic','Anthropic (Claude)','claude-haiku-5-5'],['gemini','Google Gemini','gemini-2.5-flash'],['openrouter','OpenRouter',''],['groq','Groq',''],['mistral','Mistral',''],['deepseek','DeepSeek','deepseek-chat'],['xai','xAI (Grok)',''],['together','Together',''],['custom','Custom / OpenAI-compatible','']];
const PN=p=>(PROVS.find(x=>x[0]==p)||[0,p])[1];
const STTL={tr:1,en:1,de:1,fr:1,es:1,ru:1,it:1,pt:1,nl:1,ja:1,zh:1,pl:1};
const sttLang=()=>{const l=S.set.sttLang||eff();return STTL[l]?l:'en'};
const nm=c=>{try{return new Intl.DisplayNames([c],{type:'language'}).of(c)}catch{return c}};
const visionOn=()=>S.eng.t=='api'||curVision;
const capChars=()=>S.eng.t=='api'?60000:Math.min(8000,Math.floor(S.set.ctx*1.5));
/* ---- ek simgeler, sayfalar ---- */
document.querySelector('svg symbol').parentNode.insertAdjacentHTML('beforeend','<symbol id="i-api" viewBox="0 0 24 24"><path d="M9 3v4M15 3v4M7 7h10v4a5 5 0 0 1-10 0zM12 16v5"/></symbol><symbol id="i-pulse" viewBox="0 0 24 24"><path d="M3 12h4l2-6 4 12 2-6h6"/></symbol>');
function mkPage(id,key,body){const s=document.createElement('section');s.className='page';s.id='p-'+id;s.innerHTML=`<div class="top"><h2 data-i="${key}"></h2></div><div class="pb"><div class="in" id="${body}"></div></div>`;document.querySelector('main').appendChild(s)}
function mkNav(id,icon,key){const b=document.createElement('button');b.dataset.p=id;b.onclick=()=>showPage(id);b.innerHTML=ic(icon)+`<span data-i="${key}"></span>`;const nav=document.querySelector('nav');nav.insertBefore(b,nav.querySelector('button[data-p=set]'))}
mkPage('api','api','apib');mkPage('diag','diag','diagb');mkNav('api','api','api');mkNav('diag','pulse','diag');applyI18n();
const _sp=window.showPage;window.showPage=function(n){_sp(n);if(n=='api')renderApi();if(n=='diag')renderDiag()};
/* ---- motor: yerel / API ---- */
async function localStream(msgs,on,o){const m2=msgs.map(m=>m.images&&m.images.length?{role:m.role,content:[{type:'text',text:m.content},...m.images.map(u=>({type:'image_url',image_url:{url:u}}))]}:{role:m.role,content:m.content});
 const r=await fetch(API,{method:'POST',signal:o.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({stream:true,temperature:o.temp,top_p:.95,top_k:64,repeat_penalty:1.08,max_tokens:o.max,messages:m2})});
 if(!r.ok)throw new Error('HTTP '+r.status+' '+(await r.text()).slice(0,200));const rd=r.body.getReader(),dc=new TextDecoder();let buf='',out='',fin='';
 for(;;){const{done,value}=await rd.read();if(done)break;buf+=dc.decode(value,{stream:true});const ls=buf.split('\n');buf=ls.pop();
  for(const l of ls)if(l.startsWith('data: {')){try{const j=JSON.parse(l.slice(6)).choices[0];out+=j.delta.content||'';if(j.finish_reason)fin=j.finish_reason}catch{}on(out)}}
 return{text:out,fin}}
function apiStream(msgs,on,o){return new Promise((res,rej)=>{const id='a'+Date.now();let out='';
 apiH[id]={on:t=>{out+=t;on(out)},done:d=>{delete apiH[id];d.err?rej(new Error(d.err)):res({text:out,fin:d.fin||''})}};
 if(o.signal)o.signal.addEventListener('abort',()=>{xy.apiAbort(id);delete apiH[id];const e=new Error('abort');e.name='AbortError';rej(e)});
 const c=S.apis[S.eng.p]||{};xy.apiStream(id,{provider:S.eng.p,model:c.model,base:c.base,messages:msgs,temp:o.temp,max:o.max})})}
xy.on('api:chunk',d=>apiH[d.id]&&apiH[d.id].on(d.t));xy.on('api:done',d=>apiH[d.id]&&apiH[d.id].done(d));
window.stream=(msgs,on,o)=>S.eng.t=='api'?apiStream(msgs,on,o):localStream(msgs,on,o);
window.useApi=function(p,silent){const c=S.apis[p]||{};if(!c.model){toast(T('api_nomodel'));return false}S.eng={t:'api',p};save();xy.unload();curVision=false;setStatus('ready',PN(p)+' · '+c.model);renderModels();if(!silent)toast(T('api_on',PN(p)));return true};
window.useModel=async function(f,force){if(!force&&S.eng.t=='api'&&useApi(S.eng.p,true))return;
 S.eng={t:'local'};S.model=f;save();const m=CAT.find(x=>x.file==f)||{},mm=m.mmproj&&m.mmLocal?m.mmproj.file:'';curVision=!!mm;
 setStatus('load',T('load'));renderModels();const r=await xy.load(f,+S.set.ctx,mm);setStatus(r.ok?'ready':'off',r.ok?(m.name||f)+(mm?' · '+T('vision'):''):T('off'));if(!r.ok)toast(r.error);renderModels()};
function engineMenu(){modal(`<h3>${ic('cube')} ${T('engine')}</h3><div class="eng">${CAT.filter(m=>m.local&&(!m.mmproj||m.mmLocal||true)).map(m=>`<button class="btn ${S.eng.t=='local'&&m.file==S.model?'pri':''}" onclick="closeModal();useModel('${m.file}',1)">${esc(m.name)}</button>`).join('')}${PROVS.filter(p=>hasKey[p[0]]&&(S.apis[p[0]]||{}).model).map(p=>`<button class="btn ${S.eng.t=='api'&&S.eng.p==p[0]?'pri':''}" onclick="closeModal();useApi('${p[0]}')">${esc(p[1])} · ${esc(S.apis[p[0]].model)}</button>`).join('')}</div><div class="mrow"><button class="btn" onclick="closeModal();showPage('models')">${T('models')}</button><button class="btn" onclick="closeModal();showPage('api')">API</button></div>`)}
$('pill').onclick=engineMenu;xy.keyHas().then(k=>hasKey=k);
/* ---- indirme yöneticisi ---- */
function dlText(d){if(d.state=='err')return T('err')+d.err;if(d.state=='paused')return T('paused')+' · '+fmtB(d.got||0)+(d.total?' / '+fmtB(d.total):'');if(d.retry)return T('retry',d.retry)+' · '+(d.err||'');
 return `${fmtB(d.got||0)}${d.total?' / '+fmtB(d.total):''} · ${d.total?(d.got/d.total*100).toFixed(1)+'% · ':''}${fmtB(d.speed||0)}/s · ${fmtT(d.eta)} ${T('eta')}${d.label?' · '+d.label:''}`}
function dlBar(id){const d=DL[id];if(!d)return'';const p=d.total?Math.min(100,d.got/d.total*100):0;return `<div class="bar"><div class="barf ${d.state=='run'?'run':''}" id="dlb-${id}" style="width:${p}%"></div></div><small id="dlt-${id}">${esc(dlText(d))}</small>`}
window.renderModels=function(){const L=$('mlist');if(!L)return;L.innerHTML=`<div class="card sec"><label>${T('dl_url')}</label><div class="row2"><input id="curl" placeholder="https://huggingface.co/…/resolve/main/model-Q4_K_M.gguf"><button class="btn pri" onclick="dlCustom()">${ic('down')}${T('download')}</button></div></div>`+
 CAT.map(m=>{const ready=m.local&&m.mmLocal!==false,d=DL[m.id],act=S.eng.t=='local'&&m.file==S.model;
  return `<div class="card mc ${act?'act':''}"><div class="mi"><b>${esc(m.name)}</b>${m.bundled?`<em>${T('bundled')}</em>`:''}${m.vision?`<em>${T('vision')}</em>`:''}<small>${m.base?T('base',esc(m.base))+' · ':''}${m.size||''}${m.ram?' · RAM '+m.ram:''}</small>${dlBar(m.id)}</div>${ready?`<button class="btn ${act&&status=='ready'?'':'pri'}" onclick="useModel('${m.file}',1)">${act&&status=='ready'?T('active'):T('load_b')}</button>`:d&&d.state=='run'?`<button class="btn" onclick="xy.dlCancel('${m.id}')">${ic('stop')}${T('pause')}</button>`:`<button class="btn pri" onclick="dl('${m.id}')">${ic('down')}${d&&d.state=='paused'?T('resume'):T('download')}</button>`}</div>`}).join('')+`<small class="mut">${T('lic')}</small>`};
xy.on('dl:p',d=>{const x=DL[d.id]||(DL[d.id]={state:'run'});if(d.got!=null)x.got=d.got;if(d.total)x.total=d.total;if(d.speed!=null){x.speed=d.speed;x.eta=d.eta;x.retry=0}if(d.retry){x.retry=d.retry;x.err=d.err}
 const b=$('dlb-'+d.id),t=$('dlt-'+d.id);if(b)b.style.width=(x.total?Math.min(100,x.got/x.total*100):0)+'%';if(t)t.textContent=dlText(x)});
window.dl=async function(id){const m=CAT.find(x=>x.id==id);if(!m||(DL[id]&&DL[id].state=='run'))return;const parts=[];if(!m.local)parts.push({file:m.file,url:m.url});if(m.mmproj&&!m.mmLocal)parts.push(m.mmproj);
 DL[id]={state:'run',got:0,total:0};renderModels();
 for(const p of parts){DL[id].label=p.file;DL[id].got=0;DL[id].total=0;const r=await xy.dlStart(id,p.url,p.file);if(r.paused){DL[id].state='paused';renderModels();return}if(r.error){DL[id]={state:'err',err:r.error};renderModels();toast(T('dl_fail')+r.error);return}}
 delete DL[id];toast(T('dl_done',m.name));await refreshCat()};
window.dlCustom=async function(){const u=$('curl').value.trim();if(!/^https?:\/\/.+\.gguf(\?.*)?$/i.test(u)){toast(T('dl_badurl'));return}const file=decodeURIComponent(u.split('?')[0].split('/').pop()),id='c'+Date.now();CAT.push({id,name:file,file,url:u,local:false,custom:true});await dl(id)};
/* ---- dosyalar: çevirici ---- */
const TXTX=/\.(txt|md|json|csv|tsv|log|js|ts|jsx|tsx|py|c|h|cpp|hpp|java|go|rs|sh|bash|zsh|bat|ps1|html|htm|css|xml|yml|yaml|toml|ini|sql|conf|rb|php|lua|kt|swift|r|pl|env|dockerfile|makefile)$/i;
async function coreInfo(){if(!CORE||!CORE.running)CORE=await xy.coreInfo();return CORE}
async function coreJ(path,opt){const c=await coreInfo();if(!c.running){CORE=null;throw new Error(T('core_off'))}opt=opt||{};opt.headers=Object.assign({'X-Token':c.token},opt.headers);const r=await fetch(`http://127.0.0.1:${c.port}${path}`,opt);return r.json()}
const readURL=f=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)});
const fit=(u,mx,q)=>new Promise(res=>{const i=new Image();i.onload=()=>{const k=Math.min(1,mx/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',q||.85))};i.onerror=()=>res(u);i.src=u});
async function addImage(name,url,pre){const full=await fit(url,1280,.82),th=await fit(url,480,.6);let text=pre||'';
 if(!visionOn()&&!text){const r=await xy.ocr((await fit(url,1800,.92)).split(',')[1]);text=r.text||'';if(r.error)toast(T('ocr_fail')+r.error)}files.push({name,text,img:th,full})}
async function addOne(f){const n=f.name,cap=capChars();
 if((f.type||'').startsWith('image/')||/\.(png|jpe?g|gif|webp|bmp)$/i.test(n)){toast(T('converting',n));return addImage(n,await readURL(f))}
 if(TXTX.test(n)||(f.type||'').startsWith('text/')||(!n.includes('.')&&f.size<2e5)){let t=await f.text();if(t.length>cap)t=t.slice(0,cap)+'\n…';files.push({name:n,text:t});return}
 toast(T('converting',n));const r=await coreJ('/convert?name='+encodeURIComponent(n)+'&lang='+sttLang(),{method:'POST',body:await f.arrayBuffer()});if(r.error)throw new Error(r.error);
 let t=r.text||'';if(r.meta&&Object.keys(r.meta).length)t='[meta '+JSON.stringify(r.meta)+']\n'+t;if(t.length>cap)t=t.slice(0,cap)+'\n…';if(t.trim())files.push({name:n,text:t});
 for(let i=0;i<(r.pages||[]).length;i++)await addImage(n+' p'+(i+1),r.pages[i]);if(r.note)toast(r.note)}
window.addFiles=async function(list){for(const f of list){try{await addOne(f)}catch(e){toast(f.name+': '+(e.message||e))}}chips()};
window.snap=async function(){if(snapping)return;snapping=true;const r=await xy.snap2(T('shot_hint'),!visionOn());snapping=false;showPage('chat');if(r.cancel)return;if(!r.img){toast(r.error||'?');return}
 let t=r.text||'';if(t.length>capChars())t=t.slice(0,capChars())+'…';files.push({name:'Screen',text:t,img:await thumb(r.img),full:await fit(r.img,1280,.85)});chips();if(r.error)toast(r.error);else if(!visionOn()&&!t)toast(T('notext'));$('box').focus()};
/* ---- gönderme ---- */
function mkSys(q){let s=baseSys();if(S.eng.t=='api')s=s.replace('You are Xyronix 1a, the local, independent AI assistant of Xyronix Studios, running fully offline inside Xyronix AI.','You are the AI assistant inside Xyronix AI, an app by Xyronix Studios.');return s+(S.user.name?' The user\'s name is '+S.user.name+'.':'')+(S.set.sys?' '+S.set.sys:'')+kbCtx(q)}
window.send=async function(o){o=o||{};if(busy){ctl.abort();return}let text=(o.text!=null?o.text:$('box').value).trim();if(!text&&!files.length)return;
 if(!(await ensureReady())){toast(T('nomodel'));return}if(rec)await stopRec(true);if(o.text==null)agentDepth=0;
 const vis=visionOn(),imgs=[];if(!text&&files.some(f=>f.full))text=T('shot_q');
 let content=text,show=o.show||text,img=null;
 for(const f of files){if(f.full){img=img||f.img;if(vis){imgs.push(f.full);content+=`\n[Image attached: ${f.name}]`}else content+=`\n\n[OCR text from image "${f.name}"]\n${F}\n${f.text||'(no text found)'}\n${F}`}else{content+=`\n\n[File: ${f.name}]\n${F}\n${f.text}\n${F}`;show+=`\n\n[${f.name}]`}}
 files=[];chips();if(o.text==null){$('box').value='';autosize()}
 if(!cur){cur={id:Date.now(),ws:$('ws').value,title:(show||'Chat').slice(0,32),h:[]};S.chats.unshift(cur)}
 cur.h.push({role:'user',content,show,img});renderChat();renderList();const el=msgNode({role:'assistant',content:''});el.innerHTML='<span class="orb"></span>';sc();
 busy=true;setSend(true);ctl=new AbortController();let out='',fin='';const api=S.eng.t=='api',sp=mkSys(text),budget=api?60000:localBudget(sp.length);
 const msgs=[{role:'system',content:sp},...trimH(cur.h,budget).map(m=>({role:m.role,content:m.content}))];if(imgs.length)msgs[msgs.length-1].images=imgs;
 try{const r=await stream(msgs,t=>{out=t;el.innerHTML=md(t);sc()},{signal:ctl.signal,temp:+S.set.temp,max:api?Math.max(2048,+S.set.maxTok):Math.min(+S.set.maxTok,Math.floor(S.set.ctx/3))});out=r.text;fin=r.fin}
 catch(e){if(e.name!='AbortError'&&!out)el.textContent=T('err')+e.message}
 if(out)cur.h.push({role:'assistant',content:out});else if(!el.textContent.startsWith(T('err')))el.textContent=T('stopped');
 if(fin=='length'&&out){const b=document.createElement('button');b.className='btn cont';b.textContent=T('cont');b.onclick=()=>{b.remove();send({text:'Continue exactly where you stopped.',show:'… '+T('cont')})};el.parentNode.appendChild(b)}
 save();busy=false;setSend(false);if(S.set.speak&&out){await say(out);if(S.set.voiceLoop&&!busy)listen()}};
/* ---- ses: Vosk (çekirdek) ile canlı dikte + sistem/tarayıcı TTS ---- */
window.say=function(t){t=t.replace(/```[\s\S]*?```/g,' ').replace(/[#*`_]/g,'').slice(0,1200);const l=S.set.lang=='auto'?NAV:VL[eff()]||eff();
 return new Promise(async res=>{if(window.speechSynthesis&&speechSynthesis.getVoices().length){const u=new SpeechSynthesisUtterance(t);u.lang=l;u.onend=u.onerror=()=>res();speechSynthesis.cancel();speechSynthesis.speak(u)}else{const r=await xy.tts(t,l.split('-')[0]);if(r.error)toast('TTS: '+r.error);res()}})};
window.listen=async function(){if(rec){return stopRec()}const lang=sttLang();
 try{for(;;){const r=await coreJ('/stt/prepare?lang='+lang);if(r.state=='ready')break;if(r.state=='error')throw new Error(r.err);toast(T('stt_dl',r.total?Math.round(r.got/r.total*100):0));await sleep(700)}}catch(e){toast(e.message);return}
 let ms;try{ms=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}})}catch(e){toast(T('mic_denied')+' '+e.name);return}
 let ac;try{ac=new AudioContext({sampleRate:16000})}catch{ac=new AudioContext()}const src=ac.createMediaStreamSource(ms),pr=ac.createScriptProcessor(4096,1,1),sid='s'+Date.now(),ratio=ac.sampleRate/16000;let text='',lastAct=Date.now(),heard=false;
 pr.onaudioprocess=e=>{const f=e.inputBuffer.getChannelData(0),n=Math.floor(f.length/ratio),i16=new Int16Array(n);for(let i=0;i<n;i++)i16[i]=Math.max(-1,Math.min(1,f[Math.floor(i*ratio)]))*32767;
  fq=fq.then(()=>coreJ(`/stt/feed?sid=${sid}&lang=${lang}`,{method:'POST',body:i16.buffer})).then(r=>{if(r.text){text+=(text?' ':'')+r.text;heard=true;lastAct=Date.now()}if(r.partial){heard=true;lastAct=Date.now()}$('box').value=(text+' '+(r.partial||'')).trim();autosize()}).catch(()=>{})};
 src.connect(pr);pr.connect(ac.destination);rec={ms,ac,pr,sid,get text(){return text},timer:setInterval(()=>{if(heard&&Date.now()-lastAct>1700)stopRec()},300)};$('mic').classList.add('rec')};
window.stopRec=async function(silent){if(!rec)return;const r0=rec;rec=null;clearInterval(r0.timer);$('mic').classList.remove('rec');try{r0.pr.disconnect();r0.ms.getTracks().forEach(t=>t.stop());r0.ac.close()}catch{}
 await fq;let fin='';try{fin=(await coreJ('/stt/end?sid='+r0.sid,{method:'POST'})).text||''}catch{}const all=(r0.text+' '+fin).trim();if(all){$('box').value=all;autosize()}if(!silent&&all&&S.set.voiceSend!==false)send()};
/* ---- API sayfası ---- */
window.renderApi=async function(){hasKey=await xy.keyHas();const p=S.apiSel||'openai',c=S.apis[p]||{},P=PROVS.find(x=>x[0]==p);
 $('apib').innerHTML=`<div class="card sec"><h3>${T('api_title')}</h3><p class="mut">${T('api_help')}</p><div class="stg">${PROVS.map(x=>`<button class="stc ${p==x[0]?'on':''}" onclick="S.apiSel='${x[0]}';renderApi()"><b>${esc(x[1])}</b>${hasKey[x[0]]?`<small>${T('key_saved')}</small>`:''}</button>`).join('')}</div></div>
<div class="card sec"><h3>${esc(P[1])}</h3><label>${T('api_key')}</label><div class="row2"><input id="akey" type="password" autocomplete="off" placeholder="${hasKey[p]?'••••••••••••':'sk-…'}"><button class="btn" onclick="apiSave()">${T('save')}</button>${hasKey[p]?`<button class="btn" onclick="apiDel()">${ic('trash')}</button>`:''}</div>
<label>${T('api_base')} ${p=='custom'?'':'('+T('optional')+')'}</label><input id="abase" value="${esc(c.base||'')}" placeholder="${p=='custom'?'http://localhost:1234/v1':'—'}">
<label>${T('api_model')}</label><div class="row2"><input id="amodel" list="amodels" value="${esc(c.model||P[2]||'')}"><datalist id="amodels">${(c.list||[]).map(m=>`<option value="${esc(m)}">`).join('')}</datalist><button class="btn" onclick="apiTest()">${T('api_test')}</button></div><small id="astat" class="mut"></small>
<div class="mrow" style="justify-content:flex-start"><button class="btn pri" onclick="apiUse()">${T('api_use')}</button></div></div>`};
async function apiStore(){const p=S.apiSel||'openai',k=$('akey').value.trim();if(k){await xy.keySet(p,k);hasKey[p]=true}S.apis[p]=Object.assign(S.apis[p]||{},{base:$('abase').value.trim(),model:$('amodel').value.trim()});save()}
window.apiSave=async function(){await apiStore();renderApi()};
window.apiDel=async function(){const p=S.apiSel||'openai';await xy.keySet(p,'');delete hasKey[p];if(S.eng.t=='api'&&S.eng.p==p)S.eng={t:'local'};save();renderApi()};
window.apiTest=async function(){await apiStore();const p=S.apiSel||'openai',st=$('astat');st.textContent='…';const r=await xy.apiModels(p,S.apis[p].base);if(r.error){st.textContent=T('err')+r.error;return}S.apis[p].list=r.models;save();st.textContent=T('api_n',r.models.length);$('amodels').innerHTML=r.models.map(m=>`<option value="${esc(m)}">`).join('')};
window.apiUse=async function(){await apiStore();useApi(S.apiSel||'openai')};
/* ---- tanılama sayfası ---- */
window.renderDiag=function(){$('diagb').innerHTML=`<div class="card sec"><button class="btn pri" style="width:fit-content" onclick="runDiag()">${ic('pulse')}${T('diag_run')}</button><div id="diagr"></div></div>`;runDiag()};
window.runDiag=async function(){const R=$('diagr');R.innerHTML='<span class="orb"></span>';const d=await xy.diag();
 const rows=[[T('d_sys'),true,d.platform+' · '+d.session],[T('d_engine'),d.engine.ok,d.engine.path||T('d_missing')],[T('d_models'),d.models.length>0,d.models.map(m=>m.name+' '+fmtB(m.size)).join(', ')||'—'],[T('d_core'),d.core.ok,d.core.info],[T('d_capture'),d.capture.ok,d.capture.info],[T('d_ocr'),d.ocr.ok,d.ocr.info],[T('d_tts'),d.tts.ok,d.tts.info]];
 let mic=false,me='';try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop());mic=true}catch(e){me=e.name}rows.push([T('d_mic'),mic,mic?'OK':me]);
 R.innerHTML=rows.map(r=>`<div class="drow ${r[1]?'ok':'bad'}">${ic(r[1]?'check':'alert')}<b>${esc(r[0])}</b><span>${esc(r[2])}</span></div>`).join('')+`<textarea id="dlog" readonly rows="10">${esc(d.log.join('\n'))}</textarea><button class="btn" style="width:fit-content;margin-top:8px" onclick="copy($('dlog').value)">${T('copy')}</button>`};
/* ---- ayarlar: ek kart ---- */
const _rs=window.renderSet;window.renderSet=function(){_rs();const s=S.set;$('setb').insertAdjacentHTML('beforeend',`<div class="card sec"><h3>${T('s_voice2')}</h3><label>${T('stt_lang')}</label><select onchange="setv('sttLang',this.value)"><option value="">${T('auto')}</option>${Object.keys(STTL).map(c=>`<option value="${c}" ${s.sttLang==c?'selected':''}>${nm(c)}</option>`).join('')}</select><label class="chk"><input type="checkbox" ${s.voiceSend!==false?'checked':''} onchange="setv('voiceSend',this.checked)"> ${T('voice_send')}</label><label class="chk"><input type="checkbox" ${s.voiceLoop?'checked':''} onchange="setv('voiceLoop',this.checked)"> ${T('voice_loop')}</label></div>`)};
window.__x={DL,PROVS,PN,apiStream,fmtB,fmtT,dlText,dlBar,coreJ,sleep,fit,visionOn,setVision:v=>{curVision=v},setKey:k=>{hasKey=k}};
})();
