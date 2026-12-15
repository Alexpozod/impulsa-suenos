import { POST as confirmPayku } from "@/app/api/raffles/webhook/payku/route"
import { createClient } from "@supabase/supabase-js"

// Replay the verified notification path only. Never create a new transaction.
export async function recoverPayment(id: string) {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!).schema("raffles")
  const { data, error } = await db.from("payments")
    .select("provider_payment_id,status,processed_at").eq("provider","payku").eq("id",id).single()
  if (error || !data) throw new Error("payment_lookup_failed")
  if (data.processed_at) return data.status === "approved"
  if (!["pending","processing","approved"].includes(data.status)) return false
  const response = await confirmPayku(new Request("https://localhost/", {
    method:"POST", body:JSON.stringify({payment_key:data.provider_payment_id})
  }))
  if (!response.ok) return false
  const { data: after, error: readError } = await db.from("payments")
    .select("status,processed_at").eq("id",id).single()
  return !readError && after?.status === "approved" && Boolean(after.processed_at)
}
