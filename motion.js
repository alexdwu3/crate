(()=>{
const canvas=document.querySelector('canvas'),g=canvas.getContext('2d'),pause=document.querySelector('#pause')
const paper='#e6e4dc',ink='#191915',orange='#ff4813'
const clamp=n=>Math.max(0,Math.min(1,n))
const smooth=n=>{const t=clamp(n);return t*t*(3-2*t)}
const mod=(a,n)=>((a%n)+n)%n
const random=n=>mod(Math.sin(n*127.13+317)*43758.5453,1)
const color=n=>[ink,'#696760',ink,orange,ink,'#aaa79f',ink,'#383732',orange,ink,'#97958c',ink,ink,'#65645e',ink][mod(n,15)]
let moving=!matchMedia('(prefers-reduced-motion: reduce)').matches,time=0,last=0,visible=false,frame
function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
function box(x,y,w,h,c,weight=1){
 g.strokeStyle=c;g.lineWidth=weight;g.strokeRect(x,y,w,h)
}
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w)return
 const r=Math.min(devicePixelRatio,2),mobile=w<=760
 if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){canvas.width=Math.round(w*r);canvas.height=Math.round(h*r)}
 g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h)
 // Preserve compact layouts, then ease toward the open space beside the stream.
 const wide=mobile?0:smooth((w/h-1.18)/(16/9-1.18))
 const feed=w*(mobile?.124:.123),center=w*(mobile?.616:.704-.094*wide)
 const scale=1+.075*wide
 const spacing=Math.min(w*(mobile?.265:.181),h*(mobile?.195:.28))
 const width=spacing*.815*scale,length=width*.84
 const end=h*(mobile?.702:.688),height=Math.min(width*.94,h*(mobile?.132:.175)*scale)
 const top=end-height,landing=top+height*.22,split=h*(mobile?.39:.407)
 const pitch=h/(mobile?34:40),stroke=Math.min(4.3,Math.max(2.3,height/31))
 const target=i=>center+spacing*(i-1)
 // Keep the final line aligned to the first crate as the viewport changes.
 const edge=(target(0)-width/2)+'px'
 if(canvas.parentElement.style.getPropertyValue('--crate-edge')!==edge)
  canvas.parentElement.style.setProperty('--crate-edge',edge)
 const lane=n=>[0,2,1,0,1,2][mod(n,6)]
 // One in four spines leaves the stream. Both views use the same clock.
 const travel=mobile?3.05:3.7,clock=time/1.46+travel+.32,phase=clock-travel
 // Each spine keeps a stable identity from the incoming stream to its slot.
 for(let i=0;i<3;i++){
  const x=target(i),left=x-width/2
  rect(left,top,width,height,'#d7d4ca')
  box(left,top,width,height,ink,1.5)
  rect(left+4,top+4,width-8,height-8,paper)
  box(left+4,top+4,width-8,height-8,'#89877e')
  const slots=Math.max(10,Math.floor(height/6.5)),step=(end-9-landing)/slots
  let newest=Math.floor(phase)
  while(lane(newest)!==i)newest--
  let next=newest+1
  while(lane(next)!==i)next++
  const shift=smooth(1-(next-phase)*1.65)
  let id=newest
  for(let k=0;k<slots;k++){
   const y=landing+(k+shift)*step
   g.globalAlpha=k===slots-1?1-shift:1
   rect(x-length/2,y,length,step*.69,color(id))
   g.globalAlpha=1
   do{id--}while(lane(id)!==i)
  }
  const tag=mobile?27:37
  rect(x-tag/2,end-7,tag,16,paper);box(x-tag/2,end-7,tag,16,ink)
  g.fillStyle=ink;g.font='11px monospace';g.textAlign='center';g.fillText('0'+(i+1),x,end+5)
  if(phase-newest<.7){
   g.globalAlpha=1-smooth((phase-newest)/.7)
   rect(left-1,top-1,width+2,3,orange);g.globalAlpha=1
  }
 }
 // Unselected records keep moving past the picker to the bottom edge.
 const first=Math.floor(clock*4-(h-split)/pitch)-2,lastId=Math.ceil(clock*4+split/pitch)+2
 for(let n=first;n<=lastId;n++){
  const offset=clock*4-n,chosen=mod(n,4)===0
  if(chosen&&offset>=0)continue
  const loose=smooth((-offset-1)/12)
  const x=feed+(random(n)-.5)*length*(mobile?.29:.56)*loose
  const a=(random(n+31)-.5)*.39*loose
  const c=chosen&&offset>-.8?orange:[ink,'#696760',ink,'#aaa79f',ink,'#383732',ink][mod(n,7)]
  g.save();g.translate(x,split+offset*pitch);g.rotate(a)
  rect(-length/2,-stroke/2,length,stroke,c);g.restore()
 }
 for(const sign of [-1,1]){
  const x=feed+sign*length*(mobile?.585:.65)
  rect(x-4,split,9,1.4,orange);rect(x,split-4,1.4,9,orange)
 }
 // An orange spine bends out of the feed, then settles vertically into its slot.
 for(let id=Math.floor(phase)+1;id<=Math.floor(clock);id++){
  const p=clamp((clock-id-.13)/(travel-.13)),i=lane(id)
  const u=clamp(p/.94)
  const x=feed+(target(i)-feed)*(1-Math.pow(1-u,2)*(1+u))
  const y=split+(landing-split)*(.23*(1-Math.pow(1-p,5))+.42*p+.35*p*p*p*p)
  rect(x-length/2,y-stroke/2*(1-smooth((p-.95)*20)),length,stroke,orange)
 }
}
function loop(now){
 if(now-last>15){time+=Math.min(45,now-last)/1000;draw();last=now}
 frame=requestAnimationFrame(loop)
}
function state(){
 cancelAnimationFrame(frame)
 pause.classList.toggle('play',!moving);pause.setAttribute('aria-label',moving?'Pause animation':'Play animation')
 if(moving&&visible)frame=requestAnimationFrame(loop)
}
pause.onclick=()=>{moving=!moving;state()}
new ResizeObserver(draw).observe(canvas)
new IntersectionObserver(([e])=>{visible=e.isIntersecting;state()}).observe(canvas)
draw()
})()
