// Draws words, tape and whole boards. The studio and the home page share it, so a board looks the same in both.
const FONTS=[['Caprasimo','400'],['Anton','400'],['Abril Fatface','400'],['Playfair Display','italic 600'],['Permanent Marker','400'],['Special Elite','400'],['Bodoni Moda','400'],['Bodoni Moda','italic 400'],['Instrument Sans','500'],['Syne','800'],['Bagel Fat One','400'],['Tenor Sans','400'],['Cormorant Garamond','600'],['UnifrakturMaguntia','400']];
const COLS=[['#ffffff','#1b1b1b'],['#1b1b1b','#ffffff'],['#d92b1c','#ffffff'],['#ffd23f','#3d0c24'],['#f48fb1','#3d0c24'],['#1f5fd0','#ffffff'],['#0f6b4f','#ffe9a8'],['','#1b1b1b'],['','#ffffff'],['#e6dfd6','#000'],['#ff2b00','#000000'],['#c9d0cd','#000'],['#1426ff','#ffffff'],['#ffd54a','#1b2470'],['#ff9ec4','#1b2470'],['#2743e0','#ffe9a3'],['#ff5a36','#fff6dc'],['#1f9d62','#fff6dc'],['#4b1522','#f8e9db'],['#a35f2e','#fff6ee'],['#e6d3c1','#34180f'],['#94504a','#fff6ee'],['#34180f','#eccfb0'],['#6f6a52','#fff6ee']];
const TAPES=[['#ffd23f','#fff','stripe'],['#f48fb1','#fff','dots'],['#7cc6e8','#fff','plain'],['#d92b1c','#fff','check'],['#e9dcc0','#c9b68e','plain'],['#8fbf8a','#fff','stripe'],['#b59be0','#fff','dots'],['#1b1a1a','#fff','plain'],['#cbbfae','#fff','plain'],['#f7f5f2','#1b1a1a','stripe'],['#ff2b00','#fff','plain'],['#ffffff','#000','check'],['#ff5a36','#ffe3ee','dots'],['#2743e0','#ffd54a','stripe'],['#ff9ec4','#ff5a36','check'],['#1f9d62','#ffd54a','dots'],['#c08552','#fff','plain'],['#4b1522','#fff','plain'],['#e6d3c1','#fff','plain'],['#fbf1e7','#c08552','stripe'],['#94504a','#fff','plain'],['#8c8568','#fff','plain']];
const SIZES={wide:['Landscape',1600,1000],tall:['Portrait',1000,1400],square:['Square',1300,1300],phone:['Phone wallpaper',900,1950]};
// A board that was dragged to its own size keeps it in w and h
const sizeOf=b=>b.size==='custom'&&b.w>0&&b.h>0?['Your size',b.w,b.h]:SIZES[b.size]||SIZES.wide;

const HOME_SITE='https://sparkledream.github.io/',loadImg=src=>new Promise((ok,no)=>{const i=new Image;if(src.startsWith(HOME_SITE))i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=no;i.src=src});
const toBlob=(c,t,q)=>new Promise(r=>c.toBlob(r,t,q));
const grain=loadImg('paper.jpg').catch(()=>null);
async function drawWord(p){const f=FONTS[p.font]||FONTS[0],font=f[1]+' 110px "'+f[0]+'"',[bg,ink]=COLS[p.col]||COLS[0];
  try{await document.fonts.load(font,p.text)}catch(e){}
  const L=[''];for(const w of p.text.split(/\s+/)){const t=(L[L.length-1]+' '+w).trim();t.length>18&&L[L.length-1]?L.push(w):L[L.length-1]=t}
  const c=document.createElement('canvas');let x=c.getContext('2d');x.font=font;
  const px=44,py=30,lh=128;c.width=Math.ceil(Math.max(60,...L.map(l=>x.measureText(l).width)))+px*2;c.height=L.length*lh+py*2;x=c.getContext('2d');
  if(bg){const j=n=>(p.text.charCodeAt(n%p.text.length)*(n+7))%13,W=c.width,H=c.height;x.fillStyle=bg;x.beginPath();x.moveTo(j(0),j(1));x.lineTo(W*.5,j(2)*.6);x.lineTo(W-j(3),j(4));x.lineTo(W-j(5),H-j(6));x.lineTo(W*.4,H-j(7)*.6);x.lineTo(j(8),H-j(9));x.fill();const g=await grain;if(g){x.save();x.globalCompositeOperation='multiply';x.clip();x.fillStyle=x.createPattern(g,'repeat');x.fillRect(0,0,W,H);x.restore()}}
  x.font=font;x.fillStyle=ink;x.textAlign='center';x.textBaseline='middle';L.forEach((l,i)=>x.fillText(l,c.width/2,py+lh*(i+.5)+4));return c}
function drawTape(n){const [a,b,k]=TAPES[n]||TAPES[0],c=document.createElement('canvas');c.width=520;c.height=110;const x=c.getContext('2d');
  x.beginPath();x.moveTo(0,0);x.lineTo(520,0);for(let i=0;i<=10;i++)x.lineTo(i%2?508:520,i*11);x.lineTo(0,110);for(let i=10;i>=0;i--)x.lineTo(i%2?12:0,i*11);x.closePath();x.clip();
  x.globalAlpha=.88;x.fillStyle=a;x.fillRect(0,0,520,110);x.globalAlpha=.6;x.fillStyle=x.strokeStyle=b;
  if(k==='stripe'){x.lineWidth=14;for(let i=-110;i<540;i+=42){x.beginPath();x.moveTo(i,115);x.lineTo(i+110,-5);x.stroke()}}
  if(k==='dots')for(let i=0;i<14;i++)for(let j=0;j<3;j++){x.beginPath();x.arc(i*40+(j%2?30:10),20+j*35,8,0,7);x.fill()}
  if(k==='check')for(let i=0;i<20;i++)for(let j=0;j<4;j++)if((i+j)%2)x.fillRect(i*27.5,j*27.5,27.5,27.5);
  return c}

// The whole board as one picture, `long` pixels on its longer side. `art` turns a piece into something drawable.
// `miss` counts the pieces that could not be loaded and were left out.
async function paint(board,pieces,art,long){
  const [,W,H]=sizeOf(board),s=long/Math.max(W,H),c=document.createElement('canvas');c.width=W*s;c.height=H*s;let miss=0;
  const x=c.getContext('2d');x.scale(s,s);x.fillStyle=board.bg;x.fillRect(0,0,W,H);
  const g=await grain;if(g){x.save();x.globalCompositeOperation='multiply';x.fillStyle=x.createPattern(g,'repeat');x.fillRect(0,0,W,H);x.restore()}
  for(const p of [...pieces].sort((a,b)=>a.z-b.z)){let e;try{e=await art(p)}catch(_){miss++;continue}
    const h=p.w/p.a;x.save();x.shadowColor='#0005';x.shadowBlur=12*s;x.shadowOffsetY=5*s;x.translate(p.x,p.y);x.rotate(p.r*Math.PI/180);if(p.flip)x.scale(-1,1);x.drawImage(e,-p.w/2,-h/2,p.w,h);x.restore()}
  return {c,miss}}
