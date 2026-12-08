import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { calculateCampaignBalance } from "@/lib/calculateCampaignBalance"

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


    /* =========================
       📊 CAMPAÑAS (PÚBLICO)
    ========================= */
    const { data: campaigns, error: campaignError } = await supabase
      .from("campaigns")
      .select(`
        id,
        title,
        goal_amount,
        image_url,
        status,
        created_at
      `)
      .eq("status", "active").eq("type", "crowdfunding").eq("user_email", email)
    if (campaignError) return NextResponse.json({ error: "campaign_lookup_failed" }, { status: 503 })

    const enriched = await Promise.all(
      (campaigns || []).map(async (c) => {

        const wallet = await calculateCampaignBalance(supabase, c.id)

        return {
          ...c,

          // 🔥 UNIFICAMOS NOMBRES CON FRONTEND
          current_amount: wallet.totalIn,
          available: wallet.available,

          // 🔁 COMPATIBILIDAD (por si usas otros lados)
          raised: wallet.totalIn,
          balance: wallet.available
        }
      })
    )

    return NextResponse.json(enriched, { headers: { "Cache-Control": "private, no-store" } })

  } catch (error) {
    console.error("ENRICHED ERROR:", error)

    return NextResponse.json(
      { error: "Error servidor" },
      { status: 500 }
    )
  }
}