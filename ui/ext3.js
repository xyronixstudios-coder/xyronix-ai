/* Xyronix AI 2.3 — ext3.js: yan paneli gizle / göster (Ctrl+B) */
(function(){
const st=document.createElement('style');st.textContent='#side{transition:width .35s cubic-bezier(.2,.8,.2,1),padding .35s,margin .35s,opacity .25s;overflow:hidden}#app.sc #side{width:0;padding-left:0;padding-right:0;margin-right:-10px;opacity:0;pointer-events:none;border-width:0}.sbtoggle{margin-right:2px}.sbtoggle svg{width:22px;height:22px}';document.head.appendChild(st);
I18N.en.side_toggle='Hide / show the side panel (Ctrl+B)';I18N.tr.side_toggle='Yan paneli gizle / göster (Ctrl+B)';
document.querySelector('svg symbol').parentNode.insertAdjacentHTML('beforeend','<symbol id="i-panel" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></symbol>');
const app=$('app'),apply=()=>app.classList.toggle('sc',!!S.set.sideHidden);
window.toggleSide=function(){S.set.sideHidden=!S.set.sideHidden;save();apply()};
document.querySelectorAll('.top').forEach(t=>{const b=document.createElement('button');b.className='ib sbtoggle';b.title=T('side_toggle');b.innerHTML=ic('panel');b.onclick=toggleSide;t.insertBefore(b,t.firstChild)});
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()=='b'){e.preventDefault();toggleSide()}});apply();
})();
