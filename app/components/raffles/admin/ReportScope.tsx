"use client"

const choices = [
  ["all","Todos los cobros"],
  ["sales","Sin pruebas identificadas"],
  ["tests","Solo pruebas"]
]
const clp = (n:number) => "$" + Number(n).toLocaleString("es-CL",{maximumFractionDigits:2})

export default function ReportScope({report,change}:{report:any,change:(scope:string)=>void}) {
  if (!report || report.error) return <p role="alert">No se pudo calcular el resumen. Vuelve a cargar la página.</p>
  const issues = report.orderErrors + report.ticketErrors + report.ledgerErrors
  return <section className="my-5 space-y-4 rounded-2xl bg-[#FAF9F5] p-5 text-[#002314]">
    <div className="flex flex-wrap gap-2">
      {choices.map(([id,label])=><button type="button" key={id} aria-pressed={report.scope===id}
        className={`rounded-xl px-4 py-2 font-semibold ${report.scope===id?"bg-[#7048E8] text-white":"bg-[#EDE8FD]"}`}
        onClick={()=>change(id)}>{label}</button>)}
    </div>
    <p className="text-sm">Las pruebas incluyen el sorteo TEST FLOW y los dos cobros piloto de Payku. El historial de pagos conserva todos los movimientos.</p>
    <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {[
        ["Cobrado hoy en Chile",clp(report.revenueToday)],["Descuentos",clp(report.discounts)],
        ["Comisión de pasarela",clp(report.providerFees)],["Comisiones de afiliados",clp(report.affiliateFees)],
        ["Tickets comprados",report.tickets],["Bonos",report.bonus],["Emitidos por compras",report.issued],["Cortesías",report.gifts]
      ].map(([label,value])=><div key={label}><dt className="text-sm">{label}</dt><dd className="text-xl font-bold">{value}</dd></div>)}
    </dl>
    <div className="border-t border-[#002314]/20 pt-3 text-sm space-y-1">
      <b>{issues?"Cuadratura pendiente":"Órdenes, tickets y asientos de venta conciliados"}</b>
      {issues>0 && <p>Órdenes con diferencias {report.orderErrors} · Tickets con diferencias {report.ticketErrors} · Pagos con descuadre {report.ledgerErrors} · Diferencia contable {clp(report.balance)}</p>}
      {report.feeErrors>0 && <p>{report.feeErrors} pagos con comisiones distintas en la ficha original. Se muestra la comisión contable.</p>}
      {report.stale>0 && <p>{report.stale} pagos pendientes vinculados a órdenes vencidas. Se excluyen de los ingresos.</p>}
      {report.walletGap>0 && <p className="font-semibold">Revisión global de afiliados · {clp(report.walletGap)} en retiros por encima de las comisiones registradas. Verificar respaldos antes de liquidar.</p>}
      <p>Conversión sobre intentos de pago. Hay {report.unattributed} vistas globales sin sorteo identificado.</p>
    </div>
  </section>
}
