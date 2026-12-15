"use client"
import {useEffect,useRef,useState} from "react"

async function request(data:object){
 try{return (await fetch("/api/raffles/cart",{method:"POST",headers:{"Content-Type":"application/json"},referrerPolicy:"no-referrer",keepalive:true,body:JSON.stringify(data)})).ok}catch{return false}
}
export default function CartReminder({email,qty,code,raffle}:{email:string,qty:number,code:string,raffle:string}){
 const [opt,setOpt]=useState<{email:string,key:string,raffle:string}|null>(null)
 const [message,setMessage]=useState("")
 const prior=useRef("")
 const usable=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
 function cancel(key:string){
   setOpt(null)
   setMessage("Cancelando…")
   void request({action:"cancel",key}).then(ok=>setMessage(ok?"Recordatorios cancelados.":"No pudimos confirmar la baja. Puedes cancelar desde el correo."))
 }
 useEffect(()=>{
   if(!opt)return
   if(opt.email!==email||opt.raffle!==raffle){cancel(opt.key);return}
   let active=true
   async function save(){
     const ok=await request({action:"save",key:opt!.key,consent:true,email,qty,code,raffle})
     if(active)setMessage(ok?"":"No pudimos guardar esta selección. Puedes continuar con tu compra.")
   }
   const delay=setTimeout(save,prior.current===opt.key?700:0)
   prior.current=opt.key
   let moved=false
   function wake(){moved=true}
   window.addEventListener("pointerdown",wake)
   window.addEventListener("keydown",wake)
   const timer=setInterval(()=>{if(moved&&!document.hidden){moved=false;void save()}},60000)
   return ()=>{active=false;clearTimeout(delay);clearInterval(timer);window.removeEventListener("pointerdown",wake);window.removeEventListener("keydown",wake)}
 },[opt,email,qty,code,raffle])
 return <div className="text-sm text-[#002314]">
   <label className="flex gap-3 items-start"><input type="checkbox" className="mt-1 shrink-0" disabled={!usable&&!opt} checked={!!opt} onChange={e=>{
    if(e.target.checked){setMessage("");setOpt({email,raffle,key:crypto.randomUUID()})}
    else if(opt)cancel(opt.key)
   }}/><span>Quiero guardar mi selección y recibir hasta 3 recordatorios por correo si no termino la compra. Puedo cancelarlos en cualquier momento.</span></label>
   <small role="status">{message}</small>
 </div>
}
