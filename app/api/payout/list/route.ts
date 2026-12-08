import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user?.email) return NextResponse.json({ error: "invalid session" }, { status: 401 })

    const email = user.email.toLowerCase()
    const { data: campaigns, error: campaignError } = await supabase
      .from("campaigns").select("id").eq("user_email", email).eq("type", "crowdfunding")
    if (campaignError) return NextResponse.json({ error: "campaign_lookup_failed" }, { status: 503 })
    const campaignIds = (campaigns || []).map(c => c.id)
    if (!campaignIds.length) return NextResponse.json([], { headers: { "Cache-Control": "private, no-store" } })

    // =========================
    // 🏦 PAYOUTS BASE
    // =========================
    const { data: payouts, error } = await supabase
      .from("payouts")
      .select("*")
      .eq("user_email", email)
      .in("campaign_id", campaignIds)
      .order("created_at", { ascending: false })

    if (error) {
      return NextResponse.json({ error: "error fetching payouts" }, { status: 500 })
    }

    if (!payouts || payouts.length === 0) {
      return NextResponse.json([])
    }

    // =========================
    // 📊 ENRIQUECER DATA
    // =========================
    const enriched = await Promise.all(
      payouts.map(async (p) => {

        // 📌 CAMPAÑA
        const { data: campaign } = await supabase
          .from("campaigns")
          .select("title, user_email")
          .eq("id", p.campaign_id)
          .maybeSingle()

        // 💰 LEDGER
        const { data: ledger } = await supabase
          .from("financial_ledger")
          .select("amount, type")
          .eq("campaign_id", p.campaign_id)
          .eq("status", "confirmed")

        const deposits = ledger?.filter(l => l.type === "creator_net") || []
        const withdrawals = ledger?.filter(l => l.type === "withdraw") || []

        const totalIncome = deposits.reduce((acc, d) => acc + Number(d.amount), 0)
        const totalWithdrawn = withdrawals.reduce((acc, w) => acc + Math.abs(Number(w.amount)), 0)

        const balance = totalIncome - totalWithdrawn

        return {
          ...p,
          campaign_title: campaign?.title || null,
          owner: campaign?.user_email || null,
          balance
        }
      })
    )

    return NextResponse.json(enriched, { headers: { "Cache-Control": "private, no-store" } })

  } catch (error) {
    return NextResponse.json(
      { error: "internal error" },
      { status: 500 }
    )
  }
}