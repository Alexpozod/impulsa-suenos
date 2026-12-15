"use client"
import {useState,useEffect} from "react"
import {raffleAdminFetch} from "@/lib/raffles/admin/raffleAdminFetch"
import {forecast,type Inputs,type Sales} from "@/lib/raffles/admin/profitability"

type Extra={id:string,name:string,cost:number}
type Data={plan:Inputs|null,price:number,rates:Record<string,number>,vat:number,sales:Sales,available:number,scenarios:Extra[]}
const clp=(n:number)=>n.toLocaleString("es-CL",{style:"currency",currency:"CLP",maximumFractionDigits:2})
const field="block w-full rounded-xl border border-[#002314]/20 bg-[#FAF9F5] p-3 mt-1"
const button="bg-[#7048E8] text-white rounded-xl font-semibold py-3 px-5 disabled:opacity-50"
const labels={
  prize_cost:"Premios comprometidos ($)",fixed_costs:"Otros costos fijos ($)",target_profit:"Utilidad objetivo tras reserva ($)",
  ticket_price:"Precio medio pagado por ticket ($)",marketing_percent:"Publicidad futura sobre ventas (%)",
  marketing_spent:"Publicidad gastada hasta hoy ($)",influencer_percent:"Comisión media de afiliados (%)",reserve_percent:"Reserva sobre utilidad positiva (%)"
}
const keys=Object.keys(labels) as (keyof typeof labels)[]
function Cards({items}:{items:Record<string,string|number>}){
  return <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(items).map(([label,value])=>
    <div className="rounded-xl bg-[#FAF9F5] p-4" key={label}><dt className="text-sm">{label}</dt>
      <dd className="font-bold text-xl mt-1 break-words tabular-nums">{value}</dd></div>)}</dl>
}
export default function FinancialPlanner({raffles}:{raffles:{id:string,title:string}[]}){
  const [id,select]=useState("")
  return <section className="rounded-3xl border border-[#002314]/20 bg-[#EDE8FD] text-[#002314] p-5 md:p-7 space-y-5">
    <h2 className="text-2xl font-bold">Rentabilidad por sorteo</h2>
    <label className="block">Sorteo
      <select className={field} value={id} onChange={e=>select(e.target.value)}>
        <option value="">Seleccionar sorteo</option>
        {raffles.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}
      </select>
    </label>
    {id && <Plan key={id} id={id}/>}
  </section>
}

async function request(url:string,method="GET",body?:unknown){
  const res=await raffleAdminFetch(url,{method,cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
  if(!res.ok) throw Error("request_failed")
  return res.json()
}
function Plan({id}:{id:string}){
  const endpoint="/api/admin/raffles/financial-plan/"+id
  const extras="/api/internal/raffles/financial-extra-prizes"
  const [data,set]=useState<Data|null>(null)
  const [draft,edit]=useState<Record<string,string>>({})
  const [message,notify]=useState("")
  const [busy,lock]=useState(false)
  const [name,setName]=useState("")
  const [cost,setCost]=useState("")
  useEffect(()=>{
    let live=true
    request(endpoint).then((d:Data)=>{
      if(!live)return
      const rates=Object.values(d.rates)
      const initial:Record<string,string>={}
      for(const k of keys) initial[k]=String(d.plan?.[k]??(k==="ticket_price"?d.price:""))
      initial.flow_percent=String(d.plan?.flow_percent??Math.max(...rates))
      edit(initial)
      set(d)
    }).catch(()=>{if(live)notify("No se pudo cargar el plan. Vuelve a seleccionar el sorteo.")})
    return ()=>{live=false}
  },[endpoint])
  if(!data)return <p role="status">{message||"Consultando ventas y costos…"}</p>
  const d=data,s=d.sales
  const rates=[...new Set(Object.values(d.rates))].sort((a,b)=>b-a)
  const p:Inputs={prize_cost:Number(draft.prize_cost),fixed_costs:Number(draft.fixed_costs),target_profit:Number(draft.target_profit),
    ticket_price:Number(draft.ticket_price),marketing_percent:Number(draft.marketing_percent),influencer_percent:Number(draft.influencer_percent),
    reserve_percent:Number(draft.reserve_percent),iva_percent:d.vat,flow_percent:Number(draft.flow_percent),
    marketing_spent:draft.marketing_spent===""?null:Number(draft.marketing_spent)}
  let f:ReturnType<typeof forecast>|undefined,warning=""
  try{
    if(["prize_cost","fixed_costs","target_profit"].some(k=>draft[k]===""))throw Error("Completa premios, costos fijos y utilidad objetivo. Usa 0 si corresponde.")
    if(p.ticket_price>d.price||!rates.includes(p.flow_percent)) throw Error("Revisa el precio medio y la tarifa de Payku.")
    f=forecast(p,s)
  }catch(err){warning=err instanceof Error?err.message:"Revisa los valores."}
  async function run(action:()=>Promise<void>){
    if(busy)return
    lock(true)
    notify("")
    try{await action()}catch{notify("No se pudo confirmar la operación. Recarga antes de reintentar.")}
    finally{lock(false)}
  }
  return <>
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h3 className="text-xl font-bold">Ventas comerciales · Sin pruebas</h3>
      <button disabled={busy} className="underline" onClick={()=>run(async()=>set(await request(endpoint)))}>Actualizar ventas</button>
    </div>
    <Cards items={{"Ventas":clp(s.revenue),"Pagos aprobados":s.payments,"Tickets comprados":s.tickets,"Emitidos con bonos":s.issued,
      "Pasarela con IVA":clp(s.providerFees),"Plataforma e IVA":clp(s.platformFees+s.ivaFees),"Afiliados":clp(s.affiliateFees),"Neto del organizador":clp(s.creatorNet)}}/>
    {[s.balance,s.ledgerErrors,s.ticketErrors,s.orderErrors,s.feeErrors].some(x=>x!==0)&&<p role="alert">Hay diferencias en la cuadratura. Revisa los pagos antes de usar el resultado.</p>}
    <h3 className="text-xl font-bold">Simulación en pesos chilenos</h3>
    <p className="text-sm">Precio publicado {clp(d.price)}. Ajusta el promedio para simular descuentos sin cambiar el precio de venta. Los porcentajes vacíos equivalen a cero. Si dejas el gasto publicitario vacío, se estima con el porcentaje de publicidad.</p>
    <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {keys.map(k=><label key={k} className="text-sm font-medium">{labels[k]}
        <input className={field} type="number" min="0" step={k.endsWith("percent")?"0.01":"1"} value={draft[k]} onChange={e=>{edit({...draft,[k]:e.target.value});notify("")}}/>
      </label>)}
      <label className="text-sm font-medium">Tarifa Payku antes de IVA
        <select className={field} value={draft.flow_percent} onChange={e=>{edit({...draft,flow_percent:e.target.value});notify("")}}>
          {rates.map(r=><option key={r} value={r}>{r.toLocaleString("es-CL")}% · {Object.keys(d.rates).filter(k=>d.rates[k]===r).join(", ").replaceAll("_"," ")}</option>)}
        </select>
      </label>
    </fieldset>
    <p className="text-sm">Se inicia con la tarifa Payku más alta si no hay plan. Se estima una compra por ticket, IVA de pasarela del {d.vat}% y plataforma del 10% más 19% de IVA sobre su comisión. El porcentaje medio de afiliados se aplica al neto comercial, incluyendo ventas sin código al 0%. La reserva es opcional y no calcula impuestos.</p>
    {warning&&<p role="status">{warning}</p>}
    {f&&<>
      <Cards items={{"Aporte por ticket":clp(f.contribution),"Equilibrio en tickets":f.breakEvenTickets,"Tickets para la meta":f.minimumTickets,"Ventas objetivo":clp(f.requiredRevenue),
        "Utilidad estimada en la meta":clp(f.goalProfit),"Publicidad a la fecha":clp(f.actualMarketing),"Resultado estimado hoy":f.projectedProfit===null?"En revisión":clp(f.projectedProfit),
        "Ventas adicionales necesarias":f.remainingRevenue===null?"En revisión":clp(f.remainingRevenue)}}/>
      {f.remainingTickets!==null&&<p>Faltan <strong>{f.remainingTickets.toLocaleString("es-CL")} tickets de pago</strong> para alcanzar la utilidad objetivo con el neto actual. Hay {d.available.toLocaleString("es-CL")} disponibles. Los bonos y cortesías también consumen inventario.</p>}
      {f.remainingTickets!==null&&f.remainingTickets>d.available&&<p role="alert" className="font-bold">El inventario disponible no alcanza para esta meta.</p>}
    </>}
    <button disabled={busy||!f} className={button} onClick={()=>run(async()=>{
      await request(endpoint,"POST",p)
      edit({...draft,...Object.fromEntries(keys.map(k=>[k,String(p[k]??"")]))})
      set({...d,plan:p})
      notify("Plan guardado para este sorteo.")
    })}>Guardar plan</button>
    <p role="status">{message}</p>
    <h3 className="text-xl font-bold">Escenarios de premios adicionales</h3>
    <p>Presupuesto estimado <strong>{f?.consistent?clp(f.extraPrizeCapacity):"pendiente"}</strong>. Se considera el 80% del excedente neto sobre la meta antes de la reserva. Cada alternativa se evalúa por separado. Incluye los premios confirmados en el monto comprometido.</p>
    <div className="flex flex-wrap gap-3 items-end">
      <label>Premio<input className={field} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Costo en pesos<input type="number" min="1" className={field} value={cost} onChange={e=>setCost(e.target.value)}/></label>
      <button className={button} disabled={busy||!name.trim()||!Number.isSafeInteger(+cost)||+cost<=0} onClick={()=>run(async()=>{
        const {prize}=await request(extras,"POST",{raffle_id:id,name:name.trim(),cost:+cost})
        set({...d,scenarios:[...d.scenarios,prize]})
        setCost("");setName("")
      })}>Agregar alternativa</button>
    </div>
    {d.scenarios.map(e=><div className="flex flex-wrap justify-between gap-2 border-t pt-3" key={e.id}>
      <span>{e.name} · {clp(Number(e.cost))}</span>
      <span>{!f?.consistent?"Pendiente":e.cost<=f.extraPrizeCapacity?"Dentro del presupuesto":"Supera el presupuesto"}</span>
      <button className="underline" disabled={busy} onClick={()=>{if(confirm("¿Eliminar esta alternativa?"))run(async()=>{
        await request(extras+"/"+e.id,"DELETE")
        set({...d,scenarios:d.scenarios.filter(x=>x.id!==e.id)})
      })}}>Eliminar</button>
    </div>)}
  </>
}
