(function(){const bg=document.getElementById('bg'),cv=document.createElement('canvas');cv.id='pc';bg.appendChild(cv);const x=cv.getContext('2d');let W,H,P=[],col='#8b5cf6',t0=0;
 function rs(){W=cv.width=innerWidth;H=cv.height=innerHeight;P=Array.from({length:Math.min(60,Math.floor(W*H/26000))},()=>({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.35,vy:(Math.random()-.5)*.35,r:1+Math.random()*1.8}))}
 rs();addEventListener('resize',rs);
 function frame(t){requestAnimationFrame(frame);if(t-t0<33||document.hidden)return;t0=t;x.clearRect(0,0,W,H);if(document.documentElement.dataset.anim!='full')return;x.fillStyle=col;x.strokeStyle=col;
  for(const p of P){p.x+=p.vx;p.y+=p.vy;if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1;x.globalAlpha=.5;x.beginPath();x.arc(p.x,p.y,p.r,0,6.3);x.fill()}
  for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){const dx=P[i].x-P[j].x,dy=P[i].y-P[j].y,d=dx*dx+dy*dy;if(d<14000){x.globalAlpha=(1-d/14000)*.25;x.beginPath();x.moveTo(P[i].x,P[i].y);x.lineTo(P[j].x,P[j].y);x.stroke()}}}
 requestAnimationFrame(frame);setInterval(()=>{col=getComputedStyle(document.documentElement).getPropertyValue('--a1').trim()||col},2000);
 const g=document.createElement('div');g.id='glow';document.body.appendChild(g);addEventListener('mousemove',e=>{g.style.left=e.clientX+'px';g.style.top=e.clientY+'px'});
 document.addEventListener('click',e=>{const b=e.target.closest('.btn,.sendb,.newc');if(!b)return;const r=b.getBoundingClientRect(),s=Math.max(r.width,r.height),d=document.createElement('span');d.className='ripple';d.style.cssText=`width:${s}px;height:${s}px;left:${e.clientX-r.left-s/2}px;top:${e.clientY-r.top-s/2}px`;b.appendChild(d);setTimeout(()=>d.remove(),600)})})();
