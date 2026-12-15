"use client"
import {useState,useEffect} from "react"
import {raffleAdminFetch} from "@/lib/raffles/admin/raffleAdminFetch"
import ChannelReport,{type Summary} from "./ChannelReport"
import {cleanTag} from "@/lib/raffles/analytics/attribution"

type Row={rid:string,title:string,source:string,medium:string|null,campaign:string|null,ad:string|null,
 visits:number,details:number,checkouts:number,buyers:number,attempts:number,purchases:number,revenue:number,untracked:number|null}
type Raffle={id:string,title:string,slug:string}
const money=(n:number)=>"$"+n.toLocaleString("es-CL",{maximumFractionDigits:0})
const ratio=(n:number,d:number)=>d?(100*n/d).toLocaleString("es-CL",{maximumFractionDigits:1})+"%":"—"
const field="block mt-1 w-full rounded-xl bg-[#FAF9F5] border border-[#002314]/20 p-2 text-base"
export default function Performance({scope}:{scope:string}){
  const [days,period]=useState("7")
  const [items,receive]=useState<Row[]|null>(null)
  const [summary,report]=useState<Summary|null>(null)
  const [failed,fail]=useState(false)
  const [raffles,list]=useState<Raffle[]>([])
  const [rid,select]=useState("")
  const [channel,setChannel]=useState("")
  const [campaign,setCampaign]=useState("")
  const [spend,setSpend]=useState("")
  const [revision,refresh]=useState(0)
  useEffect(()=>{
    let live=true
    raffleAdminFetch("/api/admin/raffles/list?page=1&limit=100").then(r=>r.json()).then(json=>{
      if(live)list(json.raffles||[])
    }).catch(()=>{})
    return ()=>{live=false}
  },[])
  useEffect(()=>{
    let live=true
    receive(null)
    fail(false)
    const query=new URLSearchParams({scope,days,raffle:rid,source:channel,campaign})
    raffleAdminFetch("/api/admin/raffles/analytics?"+query,{cache:"no-store"}).then(async r=>{
      if(!r.ok)throw Error()
      const json=await r.json()
      if(live){receive(json.rows);report(json.summary)}
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[scope,days,revision,rid,channel,campaign])
  const byRaffle=(items||[]).filter(r=>!rid||r.rid===rid)
  const byChannel=byRaffle.filter(r=>!channel||channel===r.source)
  const rows=byChannel.filter(r=>!campaign||campaign===r.campaign)
  const totals=summary?.totals
  const visits=totals?.visits??0,paid=totals?.purchases??0,revenue=totals?.revenue??0
  const selected=raffles.find(r=>r.id===rid)
  return <section className="space-y-5 p-5 rounded-3xl bg-[#EDE8FD] text-[#002314]">
    <div className="flex justify-between items-center flex-wrap gap-3">
      <h2 className="text-2xl font-bold">Rendimiento por canal y anuncio</h2>
      <button className="underline" onClick={()=>refresh(x=>x+1)}>Actualizar</button>
    </div>
    <p className="text-sm">Estos filtros solo afectan este bloque. Los días incluyen hoy en Chile. Cada compra se agrupa por el inicio de la visita o, si falta, por la fecha de la orden.</p>
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
      <label>Período<select className={field} value={days} onChange={e=>{period(e.target.value);setSpend("");setCampaign("");setChannel("")}}>
        <option value="1">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="0">Todo el período</option>
      </select></label>
      <label>Sorteo<select className={field} value={rid} onChange={e=>{select(e.target.value);setSpend("");setChannel("");setCampaign("")}}>
        <option value="">Todos</option>{raffles.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}
      </select></label>
      <label>Origen<select className={field} value={channel} onChange={e=>{setChannel(e.target.value);setSpend("");setCampaign("")}}>
        <option value="">Todos</option>{(summary?.sources||[]).map(c=><option key={c}>{c}</option>)}
      </select></label>
      <label>Campaña publicitaria<select className={field} value={campaign} onChange={e=>{setCampaign(e.target.value);setSpend("")}}>
        <option value="">Todas</option>{(summary?.campaigns||[]).map(c=>c&&<option key={c}>{c}</option>)}
      </select></label>
    </div>
    {failed?<p role="alert">No se pudo cargar el rendimiento.</p>:!items||!totals||!summary?<p>Cargando…</p>:!visits&&!totals.attempts?<p>Sin actividad registrada para esta selección.</p>:<>
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Object.entries({"Visitas medidas":visits,"Visitas al checkout":totals.checkouts,"Intentos de pago":totals.attempts,"Compras aprobadas":paid,
          "Conversión de visitas":ratio(totals.buyers,visits),"Aprobación de pagos":ratio(paid,totals.attempts),"Cobrado":money(revenue),"Compras sin visita medida":totals.untracked}).map(([k,v])=>
          <div className="rounded-xl p-3 bg-[#FAF9F5]" key={k}><dt className="text-sm">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>)}
      </dl>
      <ChannelReport summary={summary}/>
      {rows.length>0&&<details><summary className="cursor-pointer font-semibold">Detalle por sorteo y anuncio</summary>
      <p className="text-sm my-2">Una visita puede incluir varios sorteos. Esta tabla omite las visitas que solo vieron la portada.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead><tr>{["Sorteo","Origen y medio","Campaña","Anuncio","Visitas","Checkout","Intentos","Compras","Conversión","Cobrado"].map(k=><th key={k} className="p-2">{k}</th>)}</tr></thead>
          <tbody>{rows.map((r,i)=><tr key={i} className="border-t border-[#002314]/20">
            {[r.title,[r.source,r.medium].filter(Boolean).join(" · "),r.campaign||"—",r.ad||"—",r.visits,r.checkouts,r.attempts,r.purchases,ratio(r.buyers,r.visits),money(r.revenue)].map((v,j)=><td key={j} className="p-2">{v}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      </details>}
      {scope==="sales"&&<div className="rounded-xl p-4 bg-[#FAF9F5] space-y-2">
        <label>Gasto en publicidad de la selección ($ CLP)
          <input type="number" min="0" className={field+" max-w-xs"} value={spend} placeholder="Ingresa el gasto" onChange={e=>setSpend(e.target.value)}/>
        </label>
        <p>ROAS bruto <b>{+spend>0?(revenue/+spend).toFixed(2)+"×":"—"}</b> · Costo por compra <b>{+spend>0&&paid?money(+spend/paid):"—"}</b></p>
        <p className="text-sm">Simulación sin guardar. Filtra una campaña y usa el gasto del mismo período. El retorno usa ingresos brutos y puede incluir tráfico orgánico si mezclas orígenes.</p>
      </div>}
    </>}
    <p className="text-sm">El total cuenta una visita por sesión de pestaña con permiso de análisis, aunque se abran varios sorteos. Una nueva etiqueta o 30 minutos sin actividad medida inician otra visita. La conversión indica qué porcentaje de visitas tuvo al menos una compra. Los pagos sin visita se incluyen en el total cobrado.</p>
    {selected?<Builder key={selected.id} raffle={selected}/>:<p>Selecciona un sorteo para crear enlaces de seguimiento.</p>}
  </section>
}

function Builder({raffle}:{raffle:Raffle}){
  const [tags,set]=useState<Record<string,string>>({})
  const [notice,show]=useState("")
  const fields={utm_source:"Origen",utm_medium:"Medio",utm_campaign:"Campaña",utm_content:"Anuncio"}
  const valid=Object.keys(fields).every(k=>cleanTag(tags[k]))
  const url="https://sorteos.impulsasuenos.com/raffles/"+encodeURIComponent(raffle.slug)+"?"+new URLSearchParams(tags)
  return <details className="rounded-xl bg-[#FAF9F5] p-4">
    <summary className="font-semibold cursor-pointer">Crear enlace para un anuncio</summary>
    <p className="text-sm mt-2">Usa etiquetas cortas sin datos personales. Estas etiquetas no asignan comisiones ni descuentos.</p>
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 my-3">
      {Object.entries(fields).map(([k,label],i)=><label key={k}>{label}
        <input className={field} maxLength={100} placeholder={["instagram","paid_social","sorteo_01","video_01"][i]} value={tags[k]||""} onChange={e=>{set({...tags,[k]:e.target.value});show("")}}/>
      </label>)}
    </div>
    {valid?<><input aria-label="Enlace con etiquetas" className={field} readOnly value={url} onFocus={e=>e.target.select()}/>
      <button className="mt-2 rounded-xl px-4 py-2 text-white bg-[#7048E8]" onClick={async()=>{try{await navigator.clipboard.writeText(url);show("Enlace copiado")}catch{show("Selecciona el enlace para copiarlo.")}}}>Copiar enlace</button> <span role="status">{notice}</span></>:<p>Completa los cuatro campos con letras, números, espacios o guiones.</p>}
  </details>
}
