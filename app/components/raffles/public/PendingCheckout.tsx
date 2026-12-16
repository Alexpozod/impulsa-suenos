"use client"
import {useEffect,useRef,useState} from "react"
export type PendingInfo={until:number,amount?:number,qty?:number,canResume?:boolean}

export default function PendingCheckout({info,raffle,email,expired}:{info:PendingInfo,raffle:string,email:string,expired:()=>void}){
 const panel=useRef<HTMLDivElement>(null)
 const [now,setNow]=useState(Date.now)
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState("")
 useEffect(()=>{
  panel.current?.focus({preventScroll:true})
  panel.current?.scrollIntoView({block:"nearest"})
  const id=setInterval(()=>setNow(Date.now()),1000)
  return ()=>clearInterval(id)
 },[])
 const left=Math.max(0,Math.ceil((info.until-now)/1000))
 async function resume(){
  if(busy)return
  setBusy(true)
  setMessage("")
  try{
   const r=await fetch("/api/raffles/create-payment/resume",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","x-raffles-resume":"1"},body:JSON.stringify({email,raffle})})
   const data=await r.json()
   if(!r.ok||!data.redirect_url)throw Error()
   window.location.assign(data.redirect_url)
  }catch{
   setMessage("No pudimos confirmar el estado del pago. Si ves un cargo en tu banco, revisa tus participaciones antes de volver a pagar.")
   setBusy(false)
  }
 }
 const button="w-full rounded-xl py-3 px-4 bg-[#7048E8] font-bold text-white disabled:opacity-60"
 return <div ref={panel} tabIndex={-1} role="region" aria-label="Pago pendiente" className="mt-4 rounded-2xl bg-[#FAF9F5] p-5 text-[#002314] space-y-3">
   <h3 className="text-xl font-bold">{left?"Ya tienes una compra pendiente":"Terminó el tiempo de espera"}</h3>
   {info.qty&&<p className="font-bold">Orden anterior · {info.qty} {info.qty===1?"participación":"participaciones"} · ${Number(info.amount).toLocaleString("es-CL")}</p>}
   <p className="text-sm">Si ya pagaste, revisa tus participaciones antes de intentar otro pago.</p>
   {left>0&&info.qty&&<>
    {info.canResume&&<p className="text-sm">Si aún no pagaste, puedes continuar con la selección y el monto de tu orden anterior.</p>}
    <button className={button} disabled={busy} type="button" onClick={resume}>{busy?"Consultando Payku…":info.canResume?"Retomar pago en Payku":"Verificar estado del pago"}</button>
   </>}
   {message&&<p role="alert" className="text-sm">{message}</p>}
   <a href="/raffles/my-tickets" className="block font-bold underline">Consultar mis participaciones</a>
   {left>0?<p className="text-sm">{!info.qty&&"Si iniciaste el pago en otra pestaña o dispositivo, vuelve allí para continuar. "}Si no hubo cobro, podrás iniciar otra compra en <strong role="timer" className="tabular-nums">{Math.floor(left/60)}:{String(left%60).padStart(2,"0")}</strong>.</p>:
    <button type="button" className={button} onClick={expired}>Volver al resumen de compra</button>}
 </div>
}
