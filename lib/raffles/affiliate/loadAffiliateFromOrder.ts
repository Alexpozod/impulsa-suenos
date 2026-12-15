import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function loadAffiliateFromOrder(
  order_id: string
) {

  const { data: order, error } =
    await supabase
      .schema("raffles")
      .from("orders")
      .select("id, metadata")
      .eq("id", order_id)
      .maybeSingle()

  if (error || !order) throw new Error("affiliate_order_lookup_failed")
  const metadata = order.metadata || {}
  const code = metadata.tracking?.commercialCode
  return { commercialCode: typeof code === "string" ? code.trim().toUpperCase() : null, metadata }
}
