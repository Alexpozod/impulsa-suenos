import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function calculateAffiliateWallet(

  affiliateId: string

) {

  const { data, error } = await supabase.schema("raffles")
    .rpc("affiliate_payout_wallet", { p_affiliate_id: affiliateId }).single()
  if (error || !data) throw new Error("affiliate_wallet_unavailable")
  const row = data as Record<string,number | string>
  return {
    generated: Number(row.generated),
    paid: Number(row.paid),
    pending: Number(row.pending),
    available: Number(row.available)
  }
}
