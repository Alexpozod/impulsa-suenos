import type { SupabaseClient } from "@supabase/supabase-js"

// Only enrich the admin response. Retain the original provider field for reconciliation.
export async function reportFees(db: SupabaseClient, rows: any[] | null) {
  const ids = (rows || []).filter(p => p.status === "approved").map(p => p.id)
  if (!ids.length) return rows || []
  const {data,error} = await db.schema("raffles").from("ledger")
    .select("payment_id,amount_clp").eq("type","fee_provider").eq("status","confirmed").in("payment_id",ids)
  if (error) throw error
  const fees = new Map<string,number>()
  for (const item of data || []) fees.set(item.payment_id,(fees.get(item.payment_id) ?? 0)-Number(item.amount_clp))
  return (rows || []).map(p => ({...p, recorded_provider_fee:p.provider_fee, provider_fee:fees.get(p.id) ?? p.provider_fee}))
}
