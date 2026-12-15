"use client"
import {useState} from "react"
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip,CartesianGrid,Legend} from "recharts"

type Metrics={visits:number,visitors:number,checkouts:number,buyers:number,attempts:number,purchases:number,revenue:number,net:number|null,untracked:number}
export type Summary={
  totals:Metrics,channels:(Metrics&{source:string})[],sources:string[],campaigns:string[],
  daily:{date:string,visits:number,visitors:number,purchases:number,revenue:number}[]
}
const money=(n:number|null)=>n===null?"En revisión":"$"+n.toLocaleString("es-CL",{maximumFractionDigits:2})
const dateLabel=(d:string)=>d.split("-").reverse().join("/")
export default function ChannelReport({summary}:{summary:Summary}){
  const [metric,setMetric]=useState("traffic")
  const [costs,setCosts]=useState<Map<string,string>>(new Map())
  const [sort,setSort]=useState(false)
  function margin(row:Metrics&{source:string}){
    const cost=costs.get(row.source)
    return row.net===null||!cost||!Number.isSafeInteger(+cost)||+cost<0?null:row.net-Number(cost)
  }
  const ranking=sort?[...summary.channels].sort((a,b)=>(margin(b)??-Infinity)-(margin(a)??-Infinity)):summary.channels
  const t=summary.totals
  const day=summary.daily.length===1
  return <div className="space-y-5">
    <div className="grid sm:grid-cols-3 gap-3">
      {Object.entries({"Visitantes únicos estimados":t.visitors,"Promedio por compra":t.purchases?money(t.revenue/t.purchases):"—","Neto del organizador":money(t.net)}).map(([label,value])=>
        <div key={label} className="bg-[#FAF9F5] rounded-xl p-3"><p className="text-sm">{label}</p><strong className="text-xl">{value}</strong></div>)}
    </div>
    <section className="rounded-xl bg-[#FAF9F5] py-4 px-2">
      <div className="flex flex-wrap justify-between gap-2 px-2">
        <h3 className="font-bold">Evolución diaria</h3>
        <select aria-label="Métrica diaria" className="rounded-lg bg-[#EDE8FD] p-2" value={metric} onChange={e=>setMetric(e.target.value)}>
          <option value="traffic">Visitas y visitantes</option><option value="purchases">Compras</option><option value="revenue">Ingresos en CLP</option>
        </select>
      </div>
      <ResponsiveContainer width="100%" height={245}>
        <LineChart data={summary.daily} margin={{top:15,right:18,bottom:8,left:0}}>
          <CartesianGrid vertical={false} strokeOpacity={0.4}/>
          <XAxis dataKey="date" tickFormatter={dateLabel} minTickGap={24} fontSize={11}/>
          <YAxis allowDecimals={false} width={metric==="revenue"?95:36} fontSize={11} tickFormatter={v=>Number(v).toLocaleString("es-CL")}/>
          <Tooltip labelFormatter={v=>dateLabel(String(v))}/><Legend/>
          {metric==="traffic"&&<Line name="Visitas" dataKey="visits" stroke="#7048E8" strokeWidth={3} dot={day} isAnimationActive={false}/>}
          {metric==="traffic"&&<Line name="Visitantes estimados" dataKey="visitors" stroke="#002314" strokeDasharray="5 3" strokeWidth={2} dot={day} isAnimationActive={false}/>}
          {metric!=="traffic"&&<Line name={metric==="revenue"?"Cobrado en CLP":"Compras"} dataKey={metric} stroke="#7048E8" strokeWidth={3} dot={day} isAnimationActive={false}/>}
        </LineChart>
      </ResponsiveContainer>
    </section>
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold">Comparación de canales</h3>
        <select aria-label="Ordenar canales" className="rounded-lg bg-[#FAF9F5] p-2" value={sort?"margin":"net"} onChange={e=>setSort(e.target.value==="margin")}>
          <option value="net">Mayor ingreso neto</option>
          <option value="margin">Mayor margen tras publicidad</option>
        </select>
      </div>
      <p className="text-sm">Neto después de pasarela, plataforma, IVA de la comisión y afiliados. Ingresa el gasto en publicidad por canal para comparar márgenes. Usa 0 si el canal no tuvo costos. La simulación no se guarda y excluye premios y otros gastos comunes.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-right">
          <thead><tr>{["Canal","Únicos","Visitas","Checkout","Compras","Conversión","Cobrado","Promedio","Neto","Publicidad ($)","Margen"].map((k,i)=><th key={k} className={i?"p-2":"text-left p-2"}>{k}</th>)}</tr></thead>
          <tbody>{ranking.map(r=><tr key={r.source} className="border-t border-[#002314]/20">
            <th scope="row" className="text-left p-2">{r.source==="web"?"Web sin atribución":r.source}</th>
            {[r.visitors,r.visits,r.checkouts,r.purchases,r.visits?(100*r.buyers/r.visits).toLocaleString("es-CL",{maximumFractionDigits:1})+"%":"—",money(r.revenue),r.purchases?money(r.revenue/r.purchases):"—",money(r.net)].map((v,j)=><td key={j} className="p-2 whitespace-nowrap">{v}</td>)}
            <td className="p-2"><input className="w-28 rounded-lg bg-[#FAF9F5] px-2 py-1 text-right" aria-label={"Publicidad en "+r.source} type="number" min="0" step="1" placeholder="Sin dato" value={costs.get(r.source)??""} onChange={e=>setCosts(new Map(costs).set(r.source,e.target.value))}/></td>
            <td className="p-2 font-semibold">{margin(r)===null?"—":money(margin(r))}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="text-sm">Un visitante representa un navegador con permiso y un identificador de 30 días. Puede aparecer en varios canales o días. El total elimina las repeticiones. El tráfico directo incluye visitas sin referencia reconocible. Google orgánico se estima por procedencia o etiqueta.</p>
    </section>
  </div>
}
