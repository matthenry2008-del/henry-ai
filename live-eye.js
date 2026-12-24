// Puts the live 3D eye into the page: the nav logo, the hero and the About section.
// Needs logo-data.js and eye3d.js first. If a browser can't draw it, the original pictures load instead.
const HenryEyes=(()=>{
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches,small=matchMedia('(max-width:820px)');
 let ptr=null,at=-1e9,cap=small.matches?1.5:2;
 for(const t of['pointermove','pointerdown'])addEventListener(t,e=>{ptr=[e.clientX,e.clientY];at=performance.now()},{passive:true});
 document.documentElement.addEventListener('pointerleave',()=>{at=-1e9});
 const look=c=>{if(!ptr||performance.now()-at>3500)return null;const r=c.getBoundingClientRect(),R=r.width/2.6;return{x:(ptr[0]-r.left-r.width/2)/R,y:(ptr[1]-r.top-r.height/2)/R}};
 const all=[];
 const make=(c,o)=>{let e=null;try{e=c&&makeEye(c,o)}catch(x){console.error(x)}if(e){e.live=!still;all.push([c,e]);e.fit=()=>e.size(c.offsetWidth||2,Math.min(devicePixelRatio||1,cap))}return e};
 const load=root=>root.querySelectorAll('img[data-src]').forEach(i=>{i.src=i.dataset.src;i.hidden=false});
 // Printing: a 3D canvas can come out blank, so put a snapshot behind it first
 addEventListener('beforeprint',()=>{for(const[c,e]of all){e.draw();c.style.background=`url(${c.toDataURL()}) center/100% 100%`}});
 addEventListener('afterprint',()=>{for(const[c]of all)c.style.background=''});
 // Small logo eyes: rest in the logo pose, follow the cursor, about 30 frames a second, only while on screen
 const list=[];
 for(const box of document.querySelectorAll('[data-eye]')){const c=box.querySelector('canvas'),e=make(c,{logo:1});if(!e){c.remove();box.querySelectorAll('svg').forEach(s=>s.remove());load(box);continue}list.push({c,e,on:false})}
 const io=new IntersectionObserver(es=>{for(const x of es){const l=list.find(l=>l.c===x.target);l.on=x.isIntersecting;if(l.on){l.e.fit();l.e.draw()}}});
 const ro=new ResizeObserver(es=>{for(const x of es){const l=list.find(l=>l.c===x.target);l.e.fit();l.e.draw()}});
 for(const l of list){io.observe(l.c);ro.observe(l.c)}
 let last=0;const tick=now=>{requestAnimationFrame(tick);if(now-last<30)return;const dt=Math.min(.05,(now-last)/1000);last=now;for(const l of list)if(l.on){l.e.step(dt,look(l.c));l.e.draw()}};
 if(!still&&list.length)requestAnimationFrame(tick);
 return{make,look,load,slower(){if(cap>1){cap=Math.max(1,cap-.5);return true}return false}};
})();
