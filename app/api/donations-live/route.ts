import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  try {

    const { searchParams } = new URL(req.url)
    const campaign_id = searchParams.get("campaign_id")

    if (!campaign_id) {
      return NextResponse.json([], { status: 200 })
    }

    const { data: visible, error: visibleError } = await supabase
      .from("campaigns").select("id").eq("id", campaign_id)
      .eq("type", "crowdfunding").eq("status", "active").maybeSingle()
    if (visibleError) return NextResponse.json({ error: "campaign_lookup_failed" }, { status: 503 })
    if (!visible) return NextResponse.json([])
    /* =========================
       🔥 1. TRAER LEDGER
    ========================= */
    const { data: ledger, error } = await supabase
      .from("financial_ledger")
      .select(`
        id,
        amount,
        created_at,
        campaign_id,
        metadata,
        payment_id
      `)
      .eq("type", "payment")
      .eq("status", "confirmed")
      .eq("campaign_id", campaign_id)
      .order("created_at", { ascending: false })
      .limit(10)

    if (error) {
      console.error("Ledger error:", error)
      return NextResponse.json([], { status: 200 })
    }

    /* =========================
       🔥 2. TRAER PAYMENTS
    ========================= */
    const paymentIds = (ledger || [])
      .map(l => l.payment_id)
      .filter(Boolean)

    let paymentsMap: Record<string, any> = {}

    if (paymentIds.length > 0) {
      const { data: payments } = await supabase
        .from("payments")
        .select("payment_id, metadata")
        .in("payment_id", paymentIds)

      paymentsMap = (payments || []).reduce((acc, p) => {
        acc[p.payment_id] = p.metadata || {}
        return acc
      }, {} as Record<string, any>)
    }

    /* =========================
       🔥 3. NORMALIZACIÓN PRO FINAL
    ========================= */
    const safe = (ledger || []).map((d) => {

      const paymentMeta = paymentsMap[d.payment_id] || {}

      /* =========================
         🧠 DONOR NAME ROBUSTO
      ========================= */
      const donorName =
        paymentMeta?.donor_name ||
        d.metadata?.donor_name ||
        paymentMeta?.payer_name ||
        "Donador"

      /* =========================
         💬 MESSAGE ROBUSTO (FIX REAL)
      ========================= */
      const message =
        paymentMeta?.message ||
        paymentMeta?.message_text || // 🔥 fallback clave
        d.metadata?.message ||
        ""

      return {
        id: d.id,
        amount: d.amount,
        created_at: d.created_at,
        campaign_id: d.campaign_id,

        // 🔥 FRONTEND DIRECTO (LO QUE USA TU UI)
        donor_name: donorName,
        message: message,

        // 🔒 BACKWARD COMPATIBILITY (NO ROMPE NADA)
        metadata: {
          donor_name: donorName,
          message: message
        }
      }
    })

    return NextResponse.json(safe)

  } catch (error) {
    console.error("API error:", error)
    return NextResponse.json([], { status: 200 })
  }
}