"use client"
import {observeJourney} from "@/lib/raffles/analytics/journey"
import {useEffect,useState} from "react"
import {usePathname,useSearchParams} from "next/navigation"
import {chooseAnalytics,consentKey,currentVisit,visitorId} from "@/lib/raffles/analytics/attribution"

const excluded=new Set(["retomar","login","register","my-tickets","payment","partners","recover","update-password","bases","faq","como-funciona","privacidad","terminos","winners","cookies","landing"])
export default function RaffleMeasurement(){
  const path=usePathname()
  const params=useSearchParams()
  const [choice,setChoice]=useState<string|null>(null)
  const [,area,slug,step]=path.split("/")
  const settings=slug==="cookies"
  const details=slug&&!excluded.has(slug)&&(!step||step==="checkout")
  const eligible=area==="raffles" && (!slug||slug==="landing"||details) && params.get("pilot")!=="payku"
  useEffect(()=>{
    function read(){
      try{setChoice(localStorage.getItem(consentKey)||"ask")}catch{setChoice("no")}
    }
    read()
    window.addEventListener("storage",read)
    return ()=>window.removeEventListener("storage",read)
  },[])
  useEffect(()=>{
    if(!eligible||choice!=="yes")return
    const visit=currentVisit()
    if(!visit)return
    void fetch("/api/raffles/track-event",{
      method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,
      referrerPolicy:"no-referrer",
      body:JSON.stringify({...visit,visitorId:visitorId(),raffle_slug:details?slug:undefined,event_type:!details?"site_view":step==="checkout"?"checkout_view":"page_view"})
    }).catch(()=>{})
    if(typeof crypto.randomUUID==="function")return observeJourney(visit.visitId,!details?"Portada":step==="checkout"?"Checkout":"Detalle",consentKey)
  },[choice,eligible,details,slug,step,params])
  if(!choice||(!settings&&(!eligible||choice!=="ask")))return null
  function choose(yes:boolean){
    setChoice(chooseAnalytics(yes)&&yes?"yes":"no")
  }
  return <aside aria-label="Preferencias de análisis" className={(settings?"mx-auto my-4":"fixed bottom-3 left-3 right-3 mx-auto z-50")+" max-w-xl rounded-2xl border border-[#002314]/20 bg-[#FAF9F5] p-4 shadow-lg text-[#002314] text-sm"}>
    <p>¿Permites medir el origen de las visitas, tiempo por sección, desplazamiento y pasos de compra en Sorteos? Usaremos un identificador aleatorio en este navegador durante 30 días. Puedes cambiar tu decisión en <a className="underline" href="/raffles/cookies">Cookies</a>.</p>
    {settings&&<p className="mt-2">Análisis opcional {choice==="yes"?"activado":"desactivado"}</p>}
    <div className="flex gap-3 mt-3">
      <button type="button" className="rounded-xl px-4 py-2 border" onClick={()=>choose(false)}>Rechazar</button>
      <button type="button" className="rounded-xl px-4 py-2 bg-[#7048E8] text-white" onClick={()=>choose(true)}>Aceptar análisis</button>
    </div>
  </aside>
}
