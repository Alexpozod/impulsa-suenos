"use client"
import {useEffect,useState} from "react"
import {raffleAdminFetch} from "@/lib/raffles/admin/raffleAdminFetch"
type Row={id:string,title:string,qty:number,total:number,activity:string,sent:number,state:string,amount:number,due:string,reopened:string|null}
type Report={areas:{k:string,seconds:number,visits:number,exits:number}[]|null,depth:Record<string,number>|null,funnel:number[]}
const endpoint="/api/admin/raffles/recovery"
const money=(x:number)=>"$"+x.toLocaleString("es-CL")
export default function Recovery(){
 const [info,set]=useState<{rows:Row[],report:Report}|null>(null)
 const [msg,notify]=useState("")
 const [busy,toggle]=useState(false)
 async function load(id?:string){
  toggle(true);notify("")
  try{
   if(id){
    const res=await raffleAdminFetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})})
    notify(res.ok?"Envío aceptado.":"Sin envío confirmado. Revisa el estado actualizado.")
   }
   const r=await raffleAdminFetch(endpoint,{cache:"no-store"})
   if(!r.ok)throw Error()
   set(await r.json())
  }catch{notify("No pudimos actualizar el informe. Revisa tu sesión.")}finally{toggle(false)}
 }
 useEffect(()=>{void load()},[])
 if(!info)return <p className="p-6">{msg||"Cargando…"}</p>
 const {rows,report}=info
 const pending=rows.filter(x=>x.state==="Abandonado")
 const recovered=rows.filter(x=>x.state==="Recuperado")
 const contacted=rows.filter(x=>x.sent>0).length
 const cards=[
 ["Carritos con permiso",rows.length],["Abandonados disponibles",pending.length],["Valor potencial",money(pending.reduce((a,x)=>a+x.total,0))],
 ["Correos aceptados",rows.reduce((a,x)=>a+x.sent,0)],["Retomados",rows.filter(x=>x.reopened).length],["Recuperados",recovered.length],
 ["Cobros recuperados",money(recovered.reduce((a,x)=>a+Number(x.amount),0))],["Recuperación por contacto",contacted?(100*recovered.length/contacted).toFixed(1)+"%":"—"]]
 return <main className="p-5 space-y-6 bg-[#FAF9F5] text-[#002314]">
 <a href="/admin/raffles/analytics" className="underline">Volver a analítica</a>
 <h1 className="text-3xl font-bold">Recorrido y carritos</h1>
 <p>Últimos 30 días · Sorteos · Solo visitas con permiso de análisis. Cada etapa cuenta visitas únicas y admite entradas directas.</p>
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{["Visitas","Portada","Detalle","Selección","Checkout","Datos y términos","Salida a Payku","Pago aprobado"].map((k,i)=><div className="rounded-xl bg-[#EDE8FD] p-4" key={k}>{k}<b className="block text-2xl">{report.funnel[i]}</b></div>)}</div>
 <h2 className="font-bold text-xl">Atención y salidas estimadas</h2>
 <p>Avance medio por página · {Object.entries(report.depth||{}).map(([k,n])=>k+" "+n+"%").join(" · ")||"Sin muestras"}</p>
 <div className="overflow-auto"><table className="w-full text-left"><thead><tr>{["Sección","Visitas","Tiempo activo medio","Última sección sin compra"].map(k=><th key={k} className="p-2">{k}</th>)}</tr></thead><tbody>
 {report.areas?.map(a=><tr className="border-t" key={a.k}><td className="p-2">{a.k}</td><td>{a.visits}</td><td>{a.seconds} s</td><td>{a.exits}</td></tr>)}</tbody></table></div>
 <p className="text-sm">Tras 30 minutos sin actividad se estima la salida, excluyendo pagos aprobados o pendientes. El tiempo se pausa al ocultar la pestaña o tras 30 segundos sin interacción.</p>
 <h2 className="font-bold text-xl">Recuperación de compra</h2>
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{cards.map(([k,v])=><div key={k} className="bg-white border rounded-xl p-4">{k}<strong className="block text-xl">{v}</strong></div>)}</div>
 <p className="text-sm">Permiso independiente del análisis. Se atribuye el primer pago aprobado para el mismo correo y sorteo después de retomar desde el mensaje, dentro de 7 días del permiso. La tasa usa carritos contactados. El valor potencial es una estimación.</p>
 <button disabled={busy} onClick={()=>load()} className="underline">Actualizar</button> <span role="status">{msg}</span>
 <div className="overflow-auto"><table className="w-full text-left whitespace-nowrap"><thead><tr>{["Actividad en Chile","Sorteo","Cantidad","Total","Estado","Envíos","Acción"].map(k=><th key={k} className="p-2">{k}</th>)}</tr></thead>
 <tbody>{rows.map(x=><tr key={x.id} className="border-t"><td className="p-2">{new Date(x.activity).toLocaleString("es-CL",{timeZone:"America/Santiago"})}</td><td>{x.title}</td><td>{x.qty}</td><td>{money(x.total)}</td><td>{x.state}</td><td>{x.sent}/3</td><td>{x.state==="Abandonado"&&Date.parse(x.due)<=Date.now()&&<button className="underline" disabled={busy} onClick={()=>{if(confirm("¿Enviar el recordatorio pendiente de esta secuencia?"))void load(x.id)}}>Enviar pendiente</button>}</td></tr>)}</tbody></table></div>
 {!rows.length&&<p>Aún no hay carritos con permiso.</p>}
 </main>
}
