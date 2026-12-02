/* Xyronix AI 2.0 */
const $=i=>document.getElementById(i),F=String.fromCharCode(96).repeat(3),API='http://127.0.0.1:8765/v1/chat/completions';
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const ic=n=>`<svg class="i"><use href="#i-${n}"/></svg>`;
const D={v:3,user:{name:'',done:false},set:{theme:'dark',style:'aurora',accent:'',font:15,dense:false,ga:.72,bl:24,anim:'full',sw:1.8,rad:16,ctx:4096,temp:.7,maxTok:1024,lang:'auto',speak:false,feed:true,sys:''},ws:[''],chats:[],proj:[],model:''};
let S=Object.assign({},D,JSON.parse(localStorage.xy3||localStorage.xy2||'{}'));S.set=Object.assign({},D.set,S.set);S.user=Object.assign({},D.user,S.user);
if(S.v!==3){S.v=3;S.set.maxTok=Math.max(1024,S.set.maxTok||0);S.set.theme='dark';S.set.accent='';S.model='';if(String(S.set.lang).includes('-'))S.set.lang='auto';S.ws=S.ws.map(w=>w=='Genel'?'':w);S.chats.forEach(c=>{if(c.ws=='Genel')c.ws=''})}
const save=()=>{try{localStorage.xy3=JSON.stringify(S)}catch{toast('Storage full')}};
const NAV=navigator.language||'en',eff=()=>S.set.lang=='auto'?NAV.split('-')[0].toLowerCase():S.set.lang;
let UL='en';const setLang=()=>{UL=I18N[eff()]?eff():'en';document.documentElement.lang=eff()};
const T=(k,...a)=>{let s=(I18N[UL]||{})[k]??I18N.en[k]??k;a.forEach((v,i)=>s=s.replace('{'+i+'}',v));return s};
const LN=()=>{try{return new Intl.DisplayNames(['en'],{type:'language'}).of(eff())}catch{return eff()}};
const VL={tr:'tr-TR',en:'en-US',de:'de-DE',fr:'fr-FR',es:'es-ES',az:'az-AZ',it:'it-IT',pt:'pt-PT',ru:'ru-RU',ar:'ar-SA',ja:'ja-JP',zh:'zh-CN',nl:'nl-NL',pl:'pl-PL',ko:'ko-KR',hi:'hi-IN'};
const LANGS=['tr','en','de','fr','es','az','it','pt','ru','ar','ja','zh','nl','pl','ko','hi'];
let CAT=[],KB=[],cur=null,busy=false,ctl=null,files=[],status='off',HW={},CFG={},tcwd='',trun=null,thist=[],hi=0,snapping=false,agentDepth=0,runs={};
let P=null,pick=false,sel=null,sbusy=false,sctl=null;
const SUG=[['info','s1'],['code','s2'],['scan','s3',2],['file','s4',1],['term','s5']];
const STYLEDEF={aurora:[.72,24],solar:[.8,16],mono:[1,0],glass:[.42,38]};
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),4200)}
function applyI18n(){document.querySelectorAll('[data-i]').forEach(e=>e.textContent=T(e.dataset.i));document.querySelectorAll('[data-ph]').forEach(e=>e.placeholder=T(e.dataset.ph));document.querySelectorAll('[data-ti]').forEach(e=>e.title=T(e.dataset.ti))}
function applyTheme(){const s=S.set,r=document.documentElement,st=r.style;let t=s.theme;if(t=='system')t=matchMedia('(prefers-color-scheme:light)').matches?'light':'dark';
 r.dataset.t=t;r.dataset.s=s.style;r.dataset.anim=s.anim;if(s.accent)st.setProperty('--a1',s.accent);else st.removeProperty('--a1');
 st.setProperty('--ga',s.ga);st.setProperty('--bl',s.bl+'px');st.setProperty('--sw',s.sw);st.setProperty('--r',s.rad+'px');st.fontSize=s.font+'px';r.classList.toggle('dense',!!s.dense)}
function setv(k,v){S.set[k]=v;save();applyTheme()}
function setStyle(s){S.set.style=s;[S.set.ga,S.set.bl]=STYLEDEF[s];save();applyTheme();renderSet()}
function spkUi(){$('spkb').classList.toggle('on',!!S.set.speak)}
function showPage(n){document.querySelectorAll('.page').forEach(p=>p.classList.toggle('on',p.id=='p-'+n));document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.p==n));
 if(n=='term')$('tin').focus();if(n=='set')renderSet();if(n=='models')refreshCat();if(n=='proj')renderProj();if(n=='studio')renderStudio()}
function md(t){const bl=[];t=t.replace(new RegExp(F+'(\\w*)\\n?([\\s\\S]*?)(?:'+F+'|$)','g'),(_,l,c)=>{bl.push([l,c]);return '\u0000'+(bl.length-1)+'\u0000'});
 t=esc(t).replace(/^### (.*)$/gm,'<h4>$1</h4>').replace(/^#{1,2} (.*)$/gm,'<h3>$1</h3>').replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`([^`\n]+)`/g,'<code>$1</code>')
 .replace(/^(?:[-*] .*(?:\n|$))+/gm,m=>'<ul>'+m.trim().split('\n').map(x=>'<li>'+x.slice(2)+'</li>').join('')+'</ul>')
 .replace(/^(?:\d+\. .*(?:\n|$))+/gm,m=>'<ol>'+m.trim().split('\n').map(x=>'<li>'+x.replace(/^\d+\. /,'')+'</li>').join('')+'</ol>')
 .replace(/\n/g,'<br>').replace(/(<\/h3>|<\/h4>|<\/ul>|<\/ol>)<br>/g,'$1');
 return t.replace(/\u0000(\d+)\u0000/g,(_,i)=>{const[l,c]=bl[i],run=/^(sh|bash|shell|zsh|powershell|cmd)$/i.test(l);
  return `<div class="cb"><div class="ch"><span>${esc(l||'code')}</span><span><button data-copy>${T('copy')}</button>${run?`<button data-run>${ic('play')}${T('run')}</button>`:''}${/^html$/i.test(l)?`<button data-studio>${ic('studio')}${T('open_studio')}</button>`:''}</span></div><pre>${esc(c.replace(/\n$/,''))}</pre></div>`})}
function copy(t){try{navigator.clipboard.writeText(t)}catch{const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove()}toast(T('copied'))}
function say(t){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t.replace(/[#*`]/g,''));u.lang=S.set.lang=='auto'?NAV:VL[eff()]||eff();speechSynthesis.speak(u)}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const cb=b.closest('.cb'),d=b.dataset;
 if(d.copy!==undefined&&cb)copy(cb.querySelector('pre').textContent);
 else if(d.run!==undefined&&cb)askRun(cb.querySelector('pre').textContent.trim(),cb);
 else if(d.studio!==undefined&&cb)fromChat(cb.querySelector('pre').textContent);
 else if(d.cp!==undefined)copy(b.closest('.msg').querySelector('.ab').innerText);
 else if(d.sp!==undefined)say(b.closest('.msg').querySelector('.ab').innerText)});
function modal(h){const m=$('modal');m.innerHTML='<div class="mbox glass">'+h+'</div>';m.style.display='flex'}
const closeModal=()=>{$('modal').style.display='none'};
/* ---- sohbet ---- */
function hero(){return `<div class="hero"><div class="hlogo"><svg class="logo xl"><use href="#logo"/></svg></div><h1>${T('hello','<span class="grad">'+esc(S.user.name||'…')+'</span>')}</h1><p class="mut">${T('help')}</p><div class="sug">${SUG.map((s,i)=>`<button class="sg" style="--d:${i*.08}s" onclick="sug(${i})">${ic(s[0])}<span>${esc(T(s[1]))}</span></button>`).join('')}</div></div>`}
function sug(i){const s=SUG[i];if(s[2]==1){$('fi').click();return}if(s[2]==2){snap();return}$('box').value=T(s[1]);send()}
function msgNode(m){const d=document.createElement('div');d.className='msg '+m.role;
 if(m.role=='user')d.innerHTML='<div class="ub"></div>';else d.innerHTML=`<div class="ab"></div><div class="act"><button title="${T('copy')}" data-cp>${ic('copy')}</button><button data-sp>${ic('spk')}</button></div>`;
 const b=d.querySelector('.ub,.ab');b.innerHTML=(m.img?`<img class="uimg" src="${m.img}">`:'')+md(m.show||m.content);$('msgs').appendChild(d);return b}
function renderChat(){const m=$('msgs');$('ctitle').textContent=cur?cur.title:'';if(!cur||!cur.h.length)m.innerHTML=hero();else{m.innerHTML='';cur.h.forEach(msgNode);sc()}}
const sc=()=>{$('scroll').scrollTop=$('scroll').scrollHeight};
function newChat(){cur=null;renderChat();renderList();showPage('chat');$('box').focus()}
function renderWs(){const v=$('ws').value;$('ws').innerHTML=S.ws.map(w=>`<option value="${esc(w)}">${esc(w||T('gen'))}</option>`).join('');if(S.ws.includes(v))$('ws').value=v}
$('wsin').onkeydown=e=>{if(e.key=='Enter'&&e.target.value.trim()){S.ws.push(e.target.value.trim());save();renderWs();$('ws').value=S.ws[S.ws.length-1];e.target.value='';e.target.style.display='none';renderList()}if(e.key=='Escape')e.target.style.display='none'};
function wsAsk(){const i=$('wsin');i.style.display='block';i.focus()}
function renderList(){const l=$('list');l.innerHTML='';S.chats.filter(c=>c.ws==$('ws').value).forEach(c=>{const d=document.createElement('div');d.className='it'+(c===cur?' on':'');d.innerHTML=`<span></span><button>${ic('trash')}</button>`;d.firstChild.textContent=c.title;
 d.onclick=ev=>{if(ev.target.closest('button')){S.chats=S.chats.filter(x=>x!==c);if(cur===c)cur=null;save();renderChat();renderList();return}cur=c;renderChat();renderList();showPage('chat')};l.appendChild(d)})}
function kbCtx(q){q=q.toLowerCase();const r=KB.map(c=>[c.k.reduce((n,k)=>n+(q.includes(k)?1:0),0),c]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,3);return r.length?'\n\nKnowledge base about Xyronix Studios (Turkish, accurate; use it when relevant and answer in the user\'s language):\n'+r.map(x=>x[1].x).join('\n'):''}
const baseSys=()=>`You are Xyronix 1a, the local, independent AI assistant of Xyronix Studios, running fully offline inside Xyronix AI. ALWAYS answer in ${LN()} (the user's language) unless the user writes in another language. Write natural, grammatical, complete sentences and always finish them. Think carefully, be accurate and concise, never invent facts and say when you are unsure. For code, give complete working code in fenced blocks with a language tag. You can use the user's terminal: put ONE short, safe command in a ${F}bash block; the user must approve it first and its output is then sent back to you. NEVER suggest deleting files or system data, formatting, disk or partition operations, shutdown or reboot, or editing system files.`;
const sysPrompt=q=>baseSys()+(S.user.name?' The user\'s name is '+S.user.name+'.':'')+(S.set.sys?' '+S.set.sys:'')+kbCtx(q);
function trimH(h,budget){let n=0;const o=[];for(let i=h.length-1;i>=0;i--){n+=h[i].content.length;if(n>budget&&o.length)break;o.unshift(h[i])}return o}
function setSend(b){$('sendb').innerHTML=ic(b?'stop':'send')}
async function stream(msgs,on,o){const r=await fetch(API,{method:'POST',signal:o.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({stream:true,temperature:o.temp,top_p:.95,top_k:64,repeat_penalty:1.08,max_tokens:o.max,messages:msgs})});
 if(!r.ok)throw new Error('HTTP '+r.status);const rd=r.body.getReader(),dc=new TextDecoder();let buf='',out='',fin='';
 for(;;){const{done,value}=await rd.read();if(done)break;buf+=dc.decode(value,{stream:true});const ls=buf.split('\n');buf=ls.pop();
  for(const l of ls)if(l.startsWith('data: {')){try{const j=JSON.parse(l.slice(6)).choices[0];out+=j.delta.content||'';if(j.finish_reason)fin=j.finish_reason}catch{}on(out)}}
 return{text:out,fin}}
async function send(o){o=o||{};if(busy){ctl.abort();return}let text=(o.text!=null?o.text:$('box').value).trim();if(!text&&!files.length)return;
 if(status!='ready'){toast(T(status=='load'?'loading':'nomodel'));return}if(o.text==null)agentDepth=0;if(!text&&files.some(f=>f.img))text=T('shot_q');
 let content=text,show=o.show||text,img=null;
 for(const f of files){if(f.img){img=f.img;content+=`\n\n[OCR text of the screen area I selected]\n${F}\n${f.text||'(no text)'}\n${F}`}else{content+=`\n\n[File: ${f.name}]\n${F}\n${f.text}\n${F}`;show+=`\n\n[${f.name}]`}}
 files=[];chips();if(o.text==null){$('box').value='';autosize()}
 if(!cur){cur={id:Date.now(),ws:$('ws').value,title:show.slice(0,32),h:[]};S.chats.unshift(cur)}
 cur.h.push({role:'user',content,show,img});renderChat();renderList();const el=msgNode({role:'assistant',content:''});el.innerHTML='<span class="orb"></span>';sc();
 busy=true;setSend(true);ctl=new AbortController();let out='',fin='';const sp=sysPrompt(text),budget=Math.max(1500,S.set.ctx*3-sp.length-S.set.maxTok*3);
 try{const r=await stream([{role:'system',content:sp},...trimH(cur.h,budget).map(m=>({role:m.role,content:m.content}))],t=>{out=t;el.innerHTML=md(t);sc()},{signal:ctl.signal,temp:+S.set.temp,max:+S.set.maxTok});out=r.text;fin=r.fin}
 catch(e){if(e.name!='AbortError'&&!out)el.textContent=T('err')+e.message}
 if(out)cur.h.push({role:'assistant',content:out});else if(!el.textContent.startsWith(T('err')))el.textContent=T('stopped');
 if(fin=='length'&&out){const b=document.createElement('button');b.className='btn cont';b.textContent=T('cont');b.onclick=()=>{b.remove();send({text:'Continue exactly where you stopped.',show:'… '+T('cont')})};el.parentNode.appendChild(b)}
 save();busy=false;setSend(false);if(S.set.speak&&out)say(out)}
const autosize=()=>{const b=$('box');b.style.height='auto';b.style.height=Math.min(b.scrollHeight,180)+'px'};
$('box').oninput=autosize;$('box').onkeydown=e=>{if(e.key=='Enter'&&!e.shiftKey){e.preventDefault();send()}};
/* ---- dosya, ekran, ses ---- */
const TXT=/\.(txt|md|json|csv|log|js|ts|jsx|tsx|py|c|h|cpp|java|go|rs|sh|html|css|xml|yml|yaml|toml|ini|sql|conf)$/i;
async function addFiles(l){const cap=Math.min(8000,S.set.ctx*1.5);for(const f of l){if(!TXT.test(f.name)&&!(f.type||'').startsWith('text/')){toast(T('unsup',f.name));continue}let t=await f.text();if(t.length>cap)t=t.slice(0,cap)+'\n…';files.push({name:f.name,text:t})}chips()}
function chips(){$('chips').innerHTML=files.map((f,i)=>`<span class="chip">${f.img?`<img src="${f.img}">`:ic('file')}${esc(f.name)}<button onclick="files.splice(${i},1);chips()">${ic('x')}</button></span>`).join('')}
$('fi').onchange=e=>{addFiles([...e.target.files]);e.target.value=''};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();showPage('chat');addFiles([...e.dataTransfer.files])});
const thumb=u=>new Promise(res=>{const i=new Image();i.onload=()=>{const k=Math.min(1,480/i.naturalWidth),c=document.createElement('canvas');c.width=i.naturalWidth*k;c.height=i.naturalHeight*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.6))};i.src=u});
async function snap(){if(snapping)return;snapping=true;const r=await xy.snap(T('shot_hint'));snapping=false;showPage('chat');if(r.cancel)return;if(!r.img){toast(r.error||'?');return}
 let t=r.text||'';if(t.length>S.set.ctx*1.2)t=t.slice(0,Math.floor(S.set.ctx*1.2))+'…';files.push({name:'Screen',text:t,img:await thumb(r.img)});chips();if(r.error)toast(r.error);else if(!t)toast(T('notext'));$('box').focus()}
xy.on('snap:hotkey',()=>snap());
function listen(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return toast('Speech recognition unavailable');const r=new R();r.lang=S.set.lang=='auto'?NAV:VL[eff()]||eff();$('mic').classList.add('rec');
 r.onresult=e=>{$('box').value=e.results[0][0].transcript;send()};r.onerror=()=>toast('Speech recognition failed (internet may be required)');r.onend=()=>$('mic').classList.remove('rec');r.start()}
/* ---- modeller ---- */
function setStatus(s,t){status=s;$('pill').className='pill '+s;$('ptxt').textContent=t}
async function refreshCat(){CAT=await xy.catalog();renderModels()}
function renderModels(){$('mlist').innerHTML=CAT.map(m=>`<div class="card mc ${m.file==S.model?'act':''}"><div class="mi"><b>${esc(m.name)}</b>${m.bundled?`<em>${T('bundled')}</em>`:''}<small>${m.base?T('base',esc(m.base))+' · ':''}${m.size||''}${m.ram?' · RAM '+m.ram:''}</small></div>${m.local?`<button class="btn ${m.file==S.model&&status=='ready'?'':'pri'}" onclick="useModel('${m.file}')">${m.file==S.model&&status=='ready'?T('active'):T('load_b')}</button>`:`<button class="btn pri" id="d-${m.id}" onclick="dl('${m.id}')">${ic('down')}${T('download')}</button>`}</div>`).join('')+`<small class="mut">${T('lic')}</small>`}
async function dl(id){const m=CAT.find(x=>x.id==id);$('d-'+id).textContent='0%';try{await xy.pull(m);toast(T('dl_done',m.name))}catch(e){toast(T('dl_fail')+e.message)}refreshCat()}
async function imp(){if(await xy.import())refreshCat()}
async function useModel(f){S.model=f;save();setStatus('load',T('load'));renderModels();const r=await xy.load(f,+S.set.ctx),m=CAT.find(x=>x.file==f);setStatus(r.ok?'ready':'off',r.ok?(m?m.name:f):T('off'));if(!r.ok)toast(r.error);renderModels()}
xy.on('progress',d=>{const b=$('d-'+d.id);if(b)b.textContent=(d.p*100).toFixed(0)+'%'});xy.on('engine',d=>{setStatus('off',T('off'));toast(d.error)});
/* ---- terminal + ajan ---- */
const tpr=()=>{const h=HW.home||'';let c=tcwd||h;if(h&&c.startsWith(h))c='~'+c.slice(h.length);return(HW.user||'user')+'@xyronix:'+c+'$'};
function updP(){$('tp').textContent=tpr();$('tcwd').textContent=tcwd}
function ansi(s){const C={30:'#6b7186',31:'#ff6b6b',32:'#5fe08a',33:'#f2c94c',34:'#6ea8fe',35:'#d68cff',36:'#5fd7d7',37:'#e5e7ee',90:'#8a90a3',91:'#ff8a8a',92:'#86efac',93:'#fde68a',94:'#93c5fd',95:'#e9a8ff',96:'#7ee7e7',97:'#fff'};let open=0;
 s=esc(s.replace(/\x1b\[[0-9;?]*[A-HJKSTfhlnsu]/g,'')).replace(/\x1b\[([0-9;]*)m/g,(_,c)=>{const cs=c.split(';');if(!c||cs[0]==='0'){const o='</span>'.repeat(open);open=0;return o}let o='';for(const k of cs){if(C[k]){o+=`<span style="color:${C[k]}">`;open++}else if(k==='1'){o+='<span style="font-weight:700">';open++}}return o});return s+'</span>'.repeat(open)}
function addT(h){const t=$('tout');t.insertAdjacentHTML('beforeend',h);t.scrollTop=t.scrollHeight}
function exec(cmd,ai,cb){return new Promise(async res=>{const id='t'+Date.now()+Math.random().toString(36).slice(2,5);runs[id]={buf:'',cb,res};trun=id;
 const r=await xy.run(id,cmd,tcwd,ai);if(r.blocked){delete runs[id];trun=null;res({buf:T('blocked'),code:-1});return}tcwd=r.cwd;updP();
 if(r.instant){const q=runs[id];delete runs[id];trun=null;res({buf:q?q.buf:'',code:0})}})}
async function termExec(cmd){showPage('term');if(!cmd.trim())return;if(trun){toast(T('busy_cmd'));return}if(cmd.trim()=='clear'){$('tout').innerHTML='';return}
 if(risk(cmd)=='block'&&!confirm(T('confirm_block')+'\n\n'+cmd))return;thist.push(cmd);hi=thist.length;addT(`<span style="color:#7ee0a0">${esc(tpr())}</span> ${esc(cmd)}\n`);await exec(cmd,false)}
xy.on('term:data',d=>{const q=runs[d.id];if(q){q.buf+=d.s;q.cb&&q.cb(q.buf)}addT(ansi(d.s))});
xy.on('term:done',d=>{const q=runs[d.id];if(d.code)addT(`<span class="terr">[${T('exit',d.code)}]</span>\n`);if(q){delete runs[d.id];q.res({buf:q.buf,code:d.code})}trun=null;updP();if($('p-term').classList.contains('on'))$('tin').focus()});
$('tin').onkeydown=e=>{const i=e.target;if(e.key=='Enter'){const c=i.value;i.value='';termExec(c)}
 else if(e.key=='ArrowUp'){e.preventDefault();if(hi>0)i.value=thist[--hi]||''}else if(e.key=='ArrowDown'){e.preventDefault();hi=Math.min(hi+1,thist.length);i.value=thist[hi]||''}
 else if(e.ctrlKey&&e.key=='c'&&trun){xy.kill(trun);addT('<span class="terr">^C</span>\n')}else if(e.ctrlKey&&e.key=='l'){e.preventDefault();$('tout').innerHTML=''}};
$('p-term').onclick=()=>{if(!getSelection().toString())$('tin').focus()};
function askRun(cmd,cb){const k=risk(cmd),h=`<h3>${ic('shield')} ${T('ask_title')}</h3>`;
 if(k=='block'){modal(`${h}<div class="mc2">${esc(cmd)}</div><p class="bad">${T('blocked')}</p><div class="mrow"><button class="btn" onclick="closeModal()">OK</button></div>`);return}
 modal(`${h}<p class="mut">${T('ask_body')}</p><div class="mc2">${esc(cmd)}</div>${k=='warn'?`<p class="warnp">${ic('alert')}<span>${T('warn')}</span></p><label class="chk"><input type="checkbox" onchange="$('mallow').disabled=!this.checked"> ${T('understand')}</label>`:''}<div class="mrow"><button class="btn" onclick="closeModal()">${T('deny')}</button><button class="btn pri" id="mallow" ${k=='warn'?'disabled':''}>${T('allow')}</button></div>`);
 $('mallow').onclick=()=>{closeModal();runAI(cmd,cb)}}
async function runAI(cmd,cb){let box=cb.nextElementSibling;if(!box||!box.classList.contains('runres')){box=document.createElement('div');box.className='runres';cb.after(box)}
 box.innerHTML=`<div class="rh"><span class="orb" style="width:12px;height:12px"></span> ${T('running')}</div><pre></pre>`;const pre=box.querySelector('pre');
 addT(`<span style="color:#7ee0a0">${esc(tpr())}</span> ${esc(cmd)}\n`);const r=await exec(cmd,true,b=>{pre.innerHTML=ansi(b.slice(-4000))});
 if(r.code===-1)pre.textContent=r.buf;box.querySelector('.rh').innerHTML=ic('check')+' '+T('exit',r.code);
 if(S.set.feed&&r.code!==-1&&agentDepth<4){agentDepth++;const out=r.buf.replace(/\x1b\[[0-9;]*m/g,'').slice(-1500);
  send({text:`[${T('exit',r.code)}]\n${F}\n${out||'(no output)'}\n${F}\nBriefly explain the result to the user, or suggest one safe next step.`,show:'↩ '+T('send_out')+' · '+T('exit',r.code)})}}
/* ---- studio ---- */
const studioSys=()=>`You are Xyronix Studio, an expert front-end developer. Output ONE complete self-contained HTML file (inline CSS and JS only; no external files, CDNs or images; use inline SVG or emoji) inside a single ${F}html block, then one short sentence in ${LN()} describing the result. Make it modern, responsive, polished and accessible: good spacing, harmonious palette, smooth transitions and working interactivity. All visible text in the page must be in ${LN()} unless the user asks otherwise. When existing code and a change request are given, return the FULL updated file and change only what was asked.`;
const PICK=`<script>(function(){var on=false;addEventListener('message',function(e){if(e.data&&e.data.xy=='pick'){on=e.data.on;document.documentElement.style.cursor=on?'crosshair':''}});document.addEventListener('mouseover',function(e){if(on)e.target.style.outline='2px solid #8b5cf6'},true);document.addEventListener('mouseout',function(e){if(on)e.target.style.outline=''},true);document.addEventListener('click',function(e){if(!on)return;e.preventDefault();e.stopPropagation();e.target.style.outline='';parent.postMessage({xy:'sel',tag:e.target.tagName.toLowerCase(),html:e.target.outerHTML.replace(/ style=""/g,'').slice(0,400)},'*')},true)})()<\/script>`;
const inject=c=>c.includes('</body>')?c.replace('</body>',()=>PICK+'</body>'):c+PICK;
function extractHtml(t){const m=t.match(new RegExp(F+'(?:html)?\\n([\\s\\S]*?)(?:'+F+'|$)'));let c=m?m[1]:'';if(!c&&/<html|<!doctype/i.test(t))c=t;return c.trim()}
function newProj(){P={id:Date.now(),name:T('untitled'),code:'',v:[],log:[],t:Date.now()};S.proj.unshift(P);save();openProj(P)}
function openProj(p){if(!p)return;P=p;sel=null;showPage('studio')}
function fromChat(code){P={id:Date.now(),name:T('chat'),code,v:[],log:[],t:Date.now()};S.proj.unshift(P);save();openProj(P)}
function renderStudio(){if(!P&&S.proj.length)P=S.proj[0];$('psel').innerHTML=S.proj.map(p=>`<option value="${p.id}" ${P&&p.id==P.id?'selected':''}>${esc(p.name)}</option>`).join('');
 slog();$('sbox').placeholder=T(P&&P.code?'st_edit':'st_ph');$('pcode').value=P?P.code:'';setPreview();renderVers();schips()}
function slog(extra){$('slog').innerHTML=(P?P.log.map(l=>`<div class="ul">${esc(l.u)}</div>${l.a?`<div class="al">${esc(l.a)}</div>`:''}`).join(''):'')+(extra||'');$('slog').scrollTop=1e9}
function setPreview(){const has=P&&P.code;$('pf').srcdoc=has?inject(P.code):'';$('pe').style.display=has?'none':'flex'}
function renderVers(){$('t-vs').innerHTML=P&&P.v.length?P.v.map((v,i)=>`<div class="card vrow"><span>${T('v_n',P.v.length-i)} · ${new Date(v.t).toLocaleTimeString(UL)} · <small>${esc((v.u||'').slice(0,40))}</small></span><button class="btn" onclick="restoreV(${i})">${T('restore')}</button></div>`).join(''):''}
function pushV(u){if(P.code)P.v.unshift({code:P.code,t:Date.now(),u});P.v=P.v.slice(0,15)}
function restoreV(i){const v=P.v[i];if(!v)return;pushV('restore');P.code=v.code;save();renderStudio();showTab('pv')}
const undoV=()=>restoreV(0);
function applyCode(){pushV('manual');P.code=$('pcode').value;P.t=Date.now();save();renderStudio();showTab('pv')}
function dlProj(){if(!P||!P.code)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([P.code],{type:'text/html'}));a.download=(P.name||'project').replace(/[^\w-]+/g,'_')+'.html';a.click()}
function setDev(d){$('fr').className='fr '+d}
function showTab(t){document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab==t));['pv','cd','vs'].forEach(x=>$('t-'+x).hidden=x!=t)}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
const postPick=()=>{try{$('pf').contentWindow.postMessage({xy:'pick',on:pick},'*')}catch{}};$('pf').onload=postPick;
function togglePick(){pick=!pick;$('pickb').classList.toggle('on',pick);postPick();showTab('pv')}
addEventListener('message',e=>{if(e.source!==$('pf').contentWindow||!e.data||e.data.xy!='sel')return;sel={tag:e.data.tag,html:e.data.html};pick=false;$('pickb').classList.remove('on');postPick();schips()});
function schips(){$('schips').innerHTML=sel?`<span class="chip">${ic('pick')}${T('selected','&lt;'+esc(sel.tag)+'&gt;')}<button onclick="sel=null;schips()">${ic('x')}</button></span>`:''}
const setStBtn=b=>{$('ssend').innerHTML=ic(b?'stop':'send')};
async function studioAsk(){if(sbusy){sctl.abort();return}const text=$('sbox').value.trim();if(!text)return;if(status!='ready'){toast(T(status=='load'?'loading':'nomodel'));return}
 if(!P){P={id:Date.now(),name:T('untitled'),code:'',v:[],log:[],t:Date.now()};S.proj.unshift(P)}if(P.code.length>S.set.ctx*2){toast(T('too_big'));return}
 const msg=P.code?`Current code:\n${F}html\n${P.code}\n${F}\n${sel?`The user selected this element in the preview, change it: ${sel.html}\n`:''}Change request: ${text}`:`Create this: ${text}`;
 const sm=studioSys(),est=Math.ceil((sm.length+msg.length)/2.8),max=Math.max(600,Math.min(3500,S.set.ctx-est-120));
 $('sbox').value='';sel=null;schips();sbusy=true;setStBtn(true);P.log.push({u:text,a:''});slog('<span class="orb"></span>');showTab('cd');
 let out='',fin='',ab=false;sctl=new AbortController();
 try{const r=await stream([{role:'system',content:sm},{role:'user',content:msg}],t=>{out=t;const c=extractHtml(t);if(c)$('pcode').value=c},{signal:sctl.signal,temp:.4,max});out=r.text;fin=r.fin}catch(e){if(e.name=='AbortError')ab=true;else toast(T('err')+e.message)}
 sbusy=false;setStBtn(false);let code=ab?'':extractHtml(out);const L=P.log[P.log.length-1];
 if(code){if(!/<\/html>/i.test(code))code+='\n</body></html>';pushV(text);P.code=code;P.t=Date.now();if(P.log.length==1)P.name=text.slice(0,30);L.a=out.replace(new RegExp(F+'[\\s\\S]*?(?:'+F+'|$)'),'').trim().slice(0,240)||'✓';if(fin=='length')toast(T('cut'))}
 else L.a=ab?T('stopped'):out.slice(0,200);save();renderStudio();showTab('pv')}
$('sbox').onkeydown=e=>{if(e.key=='Enter'&&!e.shiftKey){e.preventDefault();studioAsk()}};
function renderProj(){$('pgrid').innerHTML=S.proj.length?S.proj.map((p,i)=>`<div class="card pcard" style="animation-delay:${i*.05}s"><div class="thumb" onclick="openProj(S.proj.find(x=>x.id==${p.id}))"><iframe sandbox="" tabindex="-1" srcdoc="${esc(p.code).replace(/"/g,'&quot;')}"></iframe></div><div class="pmeta"><input value="${esc(p.name)}" onchange="renameProj(${p.id},this.value)"><small>${new Date(p.t).toLocaleDateString(UL)} · ${(p.code.length/1024).toFixed(1)} KB</small><button class="ib" onclick="delProj(${p.id})">${ic('trash')}</button></div></div>`).join(''):`<p class="mut">${T('no_proj')}</p>`}
function renameProj(id,n){const p=S.proj.find(x=>x.id==id);if(p){p.name=n||p.name;save()}}
function delProj(id){S.proj=S.proj.filter(p=>p.id!=id);if(P&&P.id==id)P=null;save();renderProj()}
/* ---- ayarlar ---- */
function sl(l,k,min,max,st,u){u=u||'';return `<label>${l}: <b>${S.set[k]}${u}</b></label><input type="range" min="${min}" max="${max}" step="${st}" value="${S.set[k]}" oninput="setv('${k}',+this.value);this.previousElementSibling.querySelector('b').textContent=this.value+'${u}'">`}
function renderSet(){const s=S.set,sw=['#8b5cf6','#22d3ee','#ec4899','#10b981','#f59e0b','#3b82f6'],sel=(a,v)=>a.map(n=>`<option ${v==n?'selected':''}>${n}</option>`).join(''),nm=c=>{try{return new Intl.DisplayNames([c],{type:'language'}).of(c)}catch{return c}};
 const sty={aurora:'linear-gradient(135deg,#8b5cf6,#22d3ee)',solar:'linear-gradient(135deg,#ff7a45,#ffc857)',mono:'linear-gradient(135deg,#52525b,#e4e4e7)',glass:'linear-gradient(135deg,#60a5fa,#f0abfc)'};
 $('setb').innerHTML=`<div class="card sec"><h3>${T('s_profile')}</h3><label>${T('s_name')}</label><input value="${esc(S.user.name)}" oninput="S.user.name=this.value;save()"></div>
<div class="card sec"><h3>${T('s_look')}</h3><label>${T('s_style')}</label><div class="stg">${Object.keys(sty).map(k=>`<button class="stc ${s.style==k?'on':''}" onclick="setStyle('${k}')"><i style="background:${sty[k]}"></i>${T('st_'+k)}</button>`).join('')}</div>
<label>${T('s_theme')}</label><div class="seg">${[['dark','dark'],['light','light'],['system','system']].map(t=>`<button class="${s.theme==t[0]?'on':''}" onclick="setv('theme','${t[0]}');renderSet()">${T(t[1])}</button>`).join('')}</div>
<label>${T('accent')}</label><div class="sws">${sw.map(c=>`<button class="sw ${s.accent==c?'on':''}" style="background:${c}" onclick="setv('accent','${c}');renderSet()"></button>`).join('')}<input type="color" value="${s.accent||'#8b5cf6'}" onchange="setv('accent',this.value);renderSet()"></div>
${sl(T('glass'),'ga',.2,1,.02)}${sl(T('blur'),'bl',0,48,1,'px')}${sl(T('radius'),'rad',6,30,1,'px')}${sl(T('icon'),'sw',1.2,2.6,.1)}${sl(T('font'),'font',13,19,1,'px')}
<label class="chk"><input type="checkbox" ${s.dense?'checked':''} onchange="setv('dense',this.checked)"> ${T('dense')}</label>
<label>${T('anim')}</label><select onchange="setv('anim',this.value)">${[['full','a_full'],['less','a_less'],['off','a_off']].map(a=>`<option value="${a[0]}" ${s.anim==a[0]?'selected':''}>${T(a[1])}</option>`).join('')}</select>
<label class="chk"><input type="checkbox" ${CFG.transparent?'checked':''} onchange="xy.cfg({transparent:this.checked});CFG.transparent=this.checked;$('rst').style.display='inline-flex'"> ${T('winT')}</label><button class="btn" id="rst" style="display:none;width:fit-content" onclick="xy.relaunch()">${T('restart')}</button></div>
<div class="card sec"><h3>${T('s_lang')}</h3><select onchange="setLangUI(this.value)"><option value="auto" ${s.lang=='auto'?'selected':''}>${T('auto')}</option>${LANGS.map(c=>`<option value="${c}" ${s.lang==c?'selected':''}>${nm(c)}${I18N[c]?'':' · UI: English'}</option>`).join('')}</select></div>
<div class="card sec"><h3>${T('s_model')}</h3><label>${T('ctx')}</label><select onchange="setv('ctx',+this.value);useModel(S.model)">${sel([1024,2048,4096,8192],s.ctx)}</select>
<label>${T('maxt')}</label><select onchange="setv('maxTok',+this.value)">${sel([256,512,1024,2048],s.maxTok)}</select>${sl(T('temp'),'temp',0,1.5,.1)}
<label>${T('sysx')}</label><textarea rows="3" oninput="setv('sys',this.value)" placeholder="${T('sysx_ph')}">${esc(s.sys)}</textarea></div>
<div class="card sec"><h3>${T('s_voice')}</h3><label class="chk"><input type="checkbox" ${s.speak?'checked':''} onchange="setv('speak',this.checked);spkUi()"> ${T('speak')}</label><small>${T('hotkey')}</small></div>
<div class="card sec"><h3>${T('s_agent')}</h3><label class="chk"><input type="checkbox" ${s.feed?'checked':''} onchange="setv('feed',this.checked)"> ${T('feed')}</label></div>
<div class="card sec"><button class="btn" style="width:fit-content" onclick="if(confirm(T('reset_q'))){localStorage.clear();location.reload()}">${T('reset')}</button><small>${T('ver')}</small></div>`}
function setLangUI(v){S.set.lang=v;save();setLang();applyI18n();renderWs();renderList();renderChat();renderSet();$('tcwd').textContent=tcwd}
/* ---- kurulum ---- */
function confetti(){if(S.set.anim=='off')return;const c=document.createElement('canvas');c.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:99';c.width=innerWidth;c.height=innerHeight;document.body.appendChild(c);const x=c.getContext('2d'),cs=['#8b5cf6','#22d3ee','#ec4899','#facc15','#34d399'],p=Array.from({length:130},()=>({x:c.width/2,y:c.height/2,vx:(Math.random()-.5)*18,vy:Math.random()*-15-4,s:5+Math.random()*7,c:cs[Math.random()*5|0],r:Math.random()*6}));let n=0;
 (function f(){x.clearRect(0,0,c.width,c.height);p.forEach(q=>{q.x+=q.vx;q.y+=q.vy;q.vy+=.35;q.r+=.2;x.fillStyle=q.c;x.save();x.translate(q.x,q.y);x.rotate(q.r);x.fillRect(-q.s/2,-q.s/2,q.s,q.s*.6);x.restore()});if(++n<120)requestAnimationFrame(f);else c.remove()})()}
function onboard(){$('ob').style.display='flex';let st=0;const sty={aurora:'linear-gradient(135deg,#8b5cf6,#22d3ee)',solar:'linear-gradient(135deg,#ff7a45,#ffc857)',mono:'linear-gradient(135deg,#52525b,#e4e4e7)',glass:'linear-gradient(135deg,#60a5fa,#f0abfc)'};
 const nm=c=>{try{return new Intl.DisplayNames([c],{type:'language'}).of(c)}catch{return c}};
 const draw=()=>{$('obb').innerHTML=st==0?`<div class="hlogo"><svg class="logo xl"><use href="#logo"/></svg></div><h1>${T('welcome')}</h1><p class="mut">${T('welcome_s')}</p><input id="obn" placeholder="${T('name_q')}" value="${esc(S.user.name)}"><select style="width:100%" onchange="S.user.name=$('obn').value;setLangUI(this.value);obDraw()"><option value="auto">${T('auto')}</option>${LANGS.map(c=>`<option value="${c}" ${S.set.lang==c?'selected':''}>${nm(c)}</option>`).join('')}</select><button class="btn pri big" onclick="obNext()">${T('next')}</button>`:
  `<h1>${T('look_q')}</h1><div class="stg" style="width:100%">${Object.keys(sty).map(k=>`<button class="stc ${S.set.style==k?'on':''}" onclick="setStyle('${k}');obDraw()"><i style="background:${sty[k]}"></i>${T('st_'+k)}</button>`).join('')}</div><div class="seg">${['dark','light','system'].map(t=>`<button class="${S.set.theme==t?'on':''}" onclick="setv('theme','${t}');obDraw()">${T(t)}</button>`).join('')}</div><button class="btn pri big" onclick="obNext()">${T('start')}</button>`;if(st==0)$('obn').focus()};
 window.obDraw=draw;window.obNext=()=>{if(st==0){const n=$('obn').value.trim();if(!n){$('obn').focus();return}S.user.name=n;save();st=1;draw()}else{S.user.done=true;save();$('ob').style.display='none';renderChat();confetti();useModel(S.model)}};draw()}
(async()=>{CFG=await xy.cfg();document.documentElement.classList.toggle('tw',!!CFG.transparent);setLang();applyTheme();applyI18n();spkUi();renderWs();renderList();renderChat();showPage('chat');
 HW=await xy.hw();tcwd=HW.home;updP();KB=await xy.kb();$('hw').textContent=`RAM ${HW.ram} GB · ${HW.cores} CPU`;await refreshCat();
 if(!S.model||!CAT.some(m=>m.file==S.model&&m.local)){S.model='xyronix-1a.gguf';if(!S.user.done&&HW.ram<3)S.set.ctx=2048;save()}
 setStatus('off',T('off'));addT(`<span class="tc">${T('term_hello')}</span>\n\n`);if(!S.user.done)onboard();else useModel(S.model)})();
