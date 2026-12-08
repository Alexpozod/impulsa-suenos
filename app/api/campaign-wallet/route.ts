import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { calculateCampaignBalance } from "@/lib/calculateCampaignBalance"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  try {

    /* =========================
       🔐 AUTH
    ========================= */
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user?.email) return NextResponse.json({ error: "invalid session" }, { status: 401 })
    const email = user.email.toLowerCase()
    const user_email = email

    /* =========================
       📥 PARAMS
    ========================= */
    const { searchParams } = new URL(req.url)
    const campaign_id = searchParams.get("campaign_id")

    if (!campaign_id) {
      return NextResponse.json(
        { error: "campaign_id requerido" },
        { status: 400 }
      )
    }

    /* =========================
       🔐 VALIDAR PROPIEDAD
    ========================= */
    const { data: campaign, error: campaignError } = await supabase
      .from("campaigns")
      .select("user_email")
      .eq("id", campaign_id).eq("type", "crowdfunding")
      .maybeSingle()
    if (campaignError) return NextResponse.json({ error: "campaign_lookup_failed" }, { status: 503 })

    if (!campaign || campaign.user_email !== user_email) {
      return NextResponse.json(
        { error: "no autorizado" },
        { status: 403 }
      )
    }

    // GET is read-only. Funds release must be an authorized accounting operation.

    /* =========================
       💰 BALANCE REAL
    ========================= */
    const wallet = await calculateCampaignBalance(
      supabase,
      campaign_id
    )

    return NextResponse.json({
      balance: wallet.available,
      pending: wallet.pending,
      totalIn: wallet.totalIn,
      totalOut: wallet.totalOut
    }, { headers: { "Cache-Control": "private, no-store" } })

  } catch (error) {
    return NextResponse.json(
      { error: "Error servidor" },
      { status: 500 }
    )
  }
}