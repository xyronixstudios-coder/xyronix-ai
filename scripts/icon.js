const zlib=require('zlib'),fs=require('fs');const N=512,W=N*4+1,buf=Buffer.alloc(N*W);
for(let y=0;y<N;y++)for(let x=0;x<N;x++){const o=y*W+1+x*4,r=110,cx=Math.min(Math.max(x,r),N-r),cy=Math.min(Math.max(y,r),N-r);
 if((x-cx)**2+(y-cy)**2>r*r)continue;const t=(x+y)/(2*N);let R=139-100*t,G=92+119*t,B=255-17*t;
 const d1=Math.abs(x-y)/1.414,d2=Math.abs(x+y-N)/1.414;if(x>130&&x<382&&y>130&&y<382&&(d1<24||d2<24))R=G=B=255;
 buf[o]=R;buf[o+1]=G;buf[o+2]=B;buf[o+3]=255}
const T=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;T[n]=c>>>0}
const crc=b=>{let c=-1;for(const v of b)c=T[(c^v)&255]^(c>>>8);return(c^-1)>>>0};
const ch=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])};
const h=Buffer.alloc(13);h.writeUInt32BE(N,0);h.writeUInt32BE(N,4);h[8]=8;h[9]=6;
fs.mkdirSync('build',{recursive:true});
fs.writeFileSync('build/icon.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',h),ch('IDAT',zlib.deflateSync(buf)),ch('IEND',Buffer.alloc(0))]));
