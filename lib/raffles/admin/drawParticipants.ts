import type { SupabaseClient } from "@supabase/supabase-js"
import {readExport} from "./readExport"
import {drawList} from "./drawList"

export async function drawParticipants(db:SupabaseClient, rid:string) {
  const {data:entries}=await readExport<any>((start,end)=>db.schema("raffles")
    .from("draw_entries_v1").select("*").eq("raffle_id",rid)
    .order("ticket_number").order("id").range(start,end))
  const {data:expected,error}=await db.schema("raffles").rpc("draw_hash_v1",{rid})
  if (error) {
    if (error.message==="draw_pending_orders") throw new Error("Quedan órdenes pendientes. Revisa los pagos antes de exportar.")
    throw new Error("No se pudo conciliar la lista con las órdenes y pagos. Revisa el sorteo.")
  }
  const list=drawList(entries)
  if (expected!==list.hash) throw new Error("La lista cambió. Vuelve a exportar.")
  const tickets=entries.map(e=>({...e,maximum_payable_clp:e.student_debt_amount_clp==null?null:Math.min(Number(e.student_debt_amount_clp),5000000)}))
  return {tickets,...list}
}
