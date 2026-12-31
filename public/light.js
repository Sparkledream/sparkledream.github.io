// The room follows the clock on the visitor's own device: dawn, plain daylight, golden hour, candlelight, moonlight.
// It falls on the walls, and only faintly on a board, so its colours stay true. Saved and shared boards never have it.
// To see one at another time of day, add ?light=dawn, day, golden, candle or night to the address.
{
const LIGHT={ // on the walls, the glow from the window or the candles, and the faint wash over the board
  dawn:['linear-gradient(112deg,#ffe6de,#dcc3da 48%,#8f84b4)','radial-gradient(48% 75% at 12% 42%,#ffc4b06e,#0000 72%)','linear-gradient(112deg,#ffb7a81f,#a99ad01f)'],
  golden:['linear-gradient(108deg,#ffdca6,#f2a55f 48%,#a2512a)','radial-gradient(52% 85% at 12% 42%,#ffab4a8c,#0000 74%)','linear-gradient(108deg,#ffc25c2e,#e06a2424)'],
  candle:['radial-gradient(75% 85% at 50% 78%,#ffca86,#b96c32 46%,#3d1c0c)','radial-gradient(38% 60% at 6% 88%,#ff9a3480,#0000 72%),radial-gradient(38% 60% at 94% 88%,#ff9a3480,#0000 72%)','radial-gradient(80% 90% at 50% 80%,#ffb14a17,#7a35102e)'],
  night:['linear-gradient(114deg,#9fb5f2,#44578f 44%,#161f42)','radial-gradient(46% 80% at 12% 40%,#a9c2ff70,#0000 72%)','linear-gradient(114deg,#8ea9ff1f,#1b2a6638)']};
const at=h=>h<5?'night':h<8?'dawn':h<16?'day':h<19?'golden':h<22?'candle':'night',ask=new URLSearchParams(location.search).get('light');
const css=document.createElement('style');css.textContent=`.light{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity 3s}.light.on{opacity:1}.light.wash{z-index:1}.light.back{z-index:-1}.light.back.walls.on{opacity:.6}.light.walls{mix-blend-mode:multiply}.light.glow{mix-blend-mode:screen}
@media(prefers-reduced-motion:no-preference){.light.candle.glow i{animation:flicker 5.3s infinite}}.light i{position:absolute;inset:0}@keyframes flicker{0%,100%{opacity:1}13%{opacity:.86}21%{opacity:.97}38%{opacity:.8}46%{opacity:.95}63%{opacity:.88}71%{opacity:1}86%{opacity:.83}}`;document.head.append(css);
const stage=document.getElementById('stage'),wall=stage?.querySelector('picture');let now='';
function shine(first){const t=LIGHT[ask]||ask==='day'?ask:at(new Date().getHours());if(t===now)return;now=t;document.documentElement.dataset.light=t;
  for(const o of document.querySelectorAll('.light')){o.classList.remove('on');setTimeout(()=>o.remove(),3200)}
  if(!LIGHT[t])return;let last=wall;['walls','glow','wash'].forEach((k,n)=>{if(!stage&&k==='wash')return;const o=document.createElement('div'),i=document.createElement('i');o.className='light '+k+' '+t+(stage?'':' back');o.setAttribute('aria-hidden','true');i.style.background=LIGHT[t][n];o.append(i);
    if(!stage)document.body.append(o);else if(k==='wash')stage.append(o);else{last.after(o);last=o}if(first)o.style.transition='none';o.offsetWidth;o.classList.add('on');if(first)requestAnimationFrame(()=>o.style.transition='')})}
shine(true);setInterval(shine,60000);document.addEventListener('visibilitychange',()=>document.hidden||shine());
}
