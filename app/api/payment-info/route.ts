import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { createHash, timingSafeEqual } from "node:crypto"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
)
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" }
const pending = () => NextResponse.json({ status: "unconfirmed", amount: 0 }, { headers })
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const id = params.get("payment_id")
    const receipt = params.get("receipt")
    if (!id || !/^\d{1,30}$/.test(id) || !receipt || !/^[0-9a-f]{64}$/.test(receipt)) return pending()
    const { data: payment, error } = await supabase.from("payments")
      .select("campaign_id,amount,tip,status,metadata").eq("payment_id", id).maybeSingle()
    if (error) return NextResponse.json({ error: "confirmation_unavailable" }, { status: 503, headers })
    const stored = payment?.metadata?.receipt_hash
    if (!payment || payment.status !== "approved" || typeof stored !== "string" || !/^[0-9a-f]{64}$/.test(stored)) return pending()
    if (!timingSafeEqual(Buffer.from(stored, "hex"), createHash("sha256").update(receipt).digest())) return pending()
    const { data: ledger, error: ledgerError } = await supabase.from("financial_ledger")
      .select("type,amount,campaign_id,status").eq("payment_id", id)
    if (ledgerError) return NextResponse.json({ error: "confirmation_unavailable" }, { status: 503, headers })
    const required = ["payment","fee_mp","fee_platform","fee_platform_iva","tip","creator_net"]
    if (!required.every(type => ledger?.filter(row => row.type === type && row.campaign_id === payment.campaign_id && row.status === "confirmed").length === 1)) return pending()
    if (Number(ledger?.find(row => row.type === "payment")?.amount) !== Number(payment.amount) ||
        Number(ledger?.find(row => row.type === "tip")?.amount) !== Number(payment.tip ?? 0)) return pending()
    const { data: campaign, error: campaignError } = await supabase.from("campaigns")
      .select("id,title,status").eq("id", payment.campaign_id).eq("type", "crowdfunding").maybeSingle()
    if (campaignError) return NextResponse.json({ error: "confirmation_unavailable" }, { status: 503, headers })
    if (!campaign) return pending()
    return NextResponse.json({ status: "confirmed", amount: Number(payment.amount), campaign: campaign.status === "active" ? { id: campaign.id, title: campaign.title } : null }, { headers })
  } catch {
    return NextResponse.json({ error: "confirmation_unavailable" }, { status: 503, headers })
  }
}
