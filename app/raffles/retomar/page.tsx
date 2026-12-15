"use client"
import {useState,useEffect} from "react"
export default function Resume(){
 const [mode,setMode]=useState("")
 const [msg,setMsg]=useState("")
 useEffect(()=>setMode(location.hash.startsWith("#baja/")?"stop":"resume"),[])
 async function act(){
  setMsg("Un momento…")
  try{
   const token=location.hash.slice(1).replace(/^baja\//,"")
   const r=await fetch("/api/raffles/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:mode,token})})
   if(!r.ok)throw Error()
   if(mode==="stop"){setMsg("Cancelamos los recordatorios de compra para tu correo.");return}
   const c=await r.json()
   const path="/raffles/"+encodeURIComponent(c.slug)+"/checkout"
   sessionStorage.setItem("is.resume",JSON.stringify({path,code:c.code,until:Date.now()+120000}))
   location.replace(path+"?qty="+c.qty)
  }catch{setMsg(mode==="stop"?"No pudimos confirmar la baja. Vuelve a abrir el enlace.":"No pudimos retomar la selección. Si ya pagaste, revisa tus participaciones antes de volver a comprar.")}
 }
 return <main className="bg-[#FAF9F5] text-[#002314] py-24 px-5"><div className="mx-auto max-w-lg rounded-3xl bg-white p-8">
 <h1 className="text-3xl font-bold mb-5">{mode==="stop"?"Cancelar recordatorios":"Retomar mi selección"}</h1>
 {msg?<p role="status">{msg}</p>:mode&&<button className="bg-[#7048E8] text-white rounded-xl px-5 py-3" onClick={act}>{mode==="stop"?"Confirmar baja":"Volver al checkout"}</button>}
 <a className="block mt-6 underline" href="/raffles/my-tickets">Mis participaciones</a><a className="block mt-3 underline" href="/raffles">Ver sorteos</a></div></main>
}
