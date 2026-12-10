import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { confirmedFee, validKey, verifiedStatus } from "@/lib/raffles/payku/transaction"
import { processPayment } from "@/lib/raffles/payment"
import { releaseOrderReservations } from "@/lib/raffles/tickets/releaseOrderReservations"

export async function POST(req: Request) {
  try {
    const key = (await req.json()).payment_key
    if (!validKey(key)) return NextResponse.json({ error: "invalid_key" }, { status: 400 })
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!).schema("raffles")
    const { data: payment, error } = await db.from("payments")
      .select("id,order_id,amount_clp,status,metadata").eq("provider","payku").eq("provider_payment_id",key).single()
    if (error || !payment) throw new Error("payment_lookup_failed")
    const { status, media } = await verifiedStatus(key, payment.order_id, Number(payment.amount_clp))
    if (status === "success") {
      if (payment.metadata?.payku_rates && payment.status === "pending") {
        const fee = confirmedFee(media, payment.metadata.payku_rates)
        const { error: saveError } = await db.from("payments")
          .update({ metadata: { ...payment.metadata, payku_media: media, payku_fee_percent: fee } })
          .eq("id", payment.id).eq("status", "pending").is("metadata->>payku_fee_percent", null)
        if (saveError) throw saveError
      }
      const result = await processPayment({ provider: "payku", providerToken: key, paymentId: key })
      if (!result.success || (result.status === "ignored" && result.message !== "already_processed")) {
        throw new Error("payment_processing_incomplete")
      }
    } else if (status === "rejected") {
      const { data: failed, error: failError } = await db.from("payments").update({ status: "failed" })
        .eq("id",payment.id).in("status",["pending","failed"]).select("id").maybeSingle()
      if (failError) throw failError
      if (failed) {
        const { data: cancelled, error: cancelError } = await db.from("orders").update({ status: "cancelled" })
          .eq("id",payment.order_id).in("status",["pending","cancelled"]).select("id").maybeSingle()
        if (cancelError) throw cancelError
        if (cancelled) await releaseOrderReservations(payment.order_id)
      }
    }
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "payku_confirmation_incomplete" }, { status: 503 })
  }
}
