export const areas=["Portada","Sorteos","Cómo funciona","Ganadores","Confianza","Participar","Detalle","Galería","Selección","Checkout","Cantidad","Datos","Cupón","Resumen","Pago"] as const
export function observeJourney(visit:string,page:string,consent:string){
 const id=crypto.randomUUID(),seconds:Record<string,number>={},flags=new Set<string>()
 let seq=0,depth=0,area=page,active=Date.now(),dirty=true
 function sample(){
   const y=innerHeight*.45
   let nearest=-Infinity
   document.querySelectorAll<HTMLElement>("[data-journey]").forEach(el=>{
     const b=el.getBoundingClientRect()
     if(b.width && b.top<=y && b.top>nearest){area=el.dataset.journey!;nearest=b.top}
   })
   seconds[area]??=0
   depth=Math.max(depth,Math.min(100,Math.round(100*(scrollY+innerHeight)/document.documentElement.scrollHeight)))
   dirty=true
 }
 function flush(){
   if(!dirty)return
   try{
     if(localStorage.getItem(consent)!=="yes")return
     void fetch("/api/raffles/journey",{method:"POST",keepalive:true,referrerPolicy:"no-referrer",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({id,visit,page,area,seconds,depth,flags:[...flags],seq:++seq})}).catch(()=>{})
     dirty=false
   }catch{}
 }
 function wake(){active=Date.now()}
 function signal(e:Event){
   sample()
   flags.add(e.type.slice(3))
   flush()
 }
 function visibility(){if(document.hidden)flush();else wake()}
 const events=["scroll","pointerdown","keydown","touchstart","focus"]
 const actions=["is-pack","is-form","is-pay"]
 events.forEach(k=>window.addEventListener(k,wake,{passive:true}))
 actions.forEach(k=>window.addEventListener(k,signal))
 window.addEventListener("pagehide",flush)
 document.addEventListener("visibilitychange",visibility)
 sample()
 const tick=setInterval(()=>{
   if(!document.hidden&&document.hasFocus()&&Date.now()-active<30000){
     sample();seconds[area]++
   }
 },1000)
 const save=setInterval(flush,20000)
 return ()=>{
  clearInterval(tick);clearInterval(save)
  events.forEach(k=>window.removeEventListener(k,wake))
  actions.forEach(k=>window.removeEventListener(k,signal))
  window.removeEventListener("pagehide",flush)
  document.removeEventListener("visibilitychange",visibility)
  flush()
 }
}
