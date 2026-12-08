import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function reconcileCampaign(campaign_id: string) {
  try {
    const { data, error } = await supabase
      .from("financial_ledger")
      .select("amount, flow_type, type")
      .eq("campaign_id", campaign_id)
      .eq("status", "confirmed")

    if (error || !data) {
      return {
        ok: false,
        balance: 0,
      }
    }

    let totalIn = 0
    let totalOut = 0

    for (const row of data) {
      const amount = Number(row.amount || 0)

      // Creator net is already after provider/platform fees and tax.
      // Gross payment and fee rows must not be counted a second time.
      if (row.type === "creator_net") {
        totalIn += amount
      } else if (row.type === "withdraw") {
        totalOut += Math.abs(amount)
      }
    }

    const balance = totalIn - totalOut

    return {
      ok: true,
      totalIn,
      totalOut,
      balance,
    }

  } catch (error) {
    return {
      ok: false,
      balance: 0,
    }
  }
}