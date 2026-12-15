import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { confirmedFee, validKey, verifiedStatus } from "@/lib/raffles/payku/transaction"
import { processPayment } from "@/lib/raffles/payment"


export async function POST(req: Request) {
  try {
    const body = await req.json()
    const order = body?.return_order
    const byOrder = typeof order === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(order)
    if (!byOrder && !validKey(body?.payment_key)) return NextResponse.json({ error: "invalid_key" }, { status: 400 })
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!).schema("raffles")
    const { data: payment, error } = await db.from("payments")
      .select("id,order_id,provider_payment_id,amount_clp,status,metadata,processed_at").eq("provider","payku")
      .eq(byOrder ? "order_id" : "provider_payment_id", byOrder ? order : body.payment_key).single()
    if (error || !payment) throw new Error("payment_lookup_failed")
    if (payment.processed_at || (byOrder && payment.status !== "pending")) return NextResponse.json({ ok: true })
    // Neither the return URL nor the notification proves payment. Verify with the stored checkout ID.
    const key = payment.provider_payment_id
    if (!validKey(key)) throw new Error("invalid_stored_key")
    const { status, media } = await verifiedStatus(key, payment.order_id, Number(payment.amount_clp))
    if (status === "success") {
      const owner = crypto.randomUUID()
      const { data: claimed, error: claimError } = await db.rpc("claim_payku_processing", {
        p_id: payment.id, p_owner: owner
      })
      if (claimError || !claimed) throw new Error("payment_processing_incomplete")
      try {
        const { data: current, error: readError } = await db.from("payments")
          .select("processed_at").eq("id", payment.id).single()
        if (readError || !current) throw new Error("payment_lookup_failed")
        if (current.processed_at) return NextResponse.json({ ok: true })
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
      } finally {
        const { error: releaseError } = await db.from("payku_processing_leases")
          .delete().eq("payment_id", payment.id).eq("owner", owner)
        if (releaseError) console.error("payku_unlock_failed")
      }
    } else if (status === "rejected") {
      // A declined card can be retried in the same hosted session.
      // Let expire_reservations_atomic release unpaid orders at the reservation deadline.
      console.info("payku_attempt_rejected")
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    const allowed = ["payku_mismatch","payku_review_required","payku_unrecognized_medium","payment_lookup_failed","payment_processing_incomplete","ticket_confirmation_requires_reconciliation","payku_ticket_email_failed"]
    console.error("payku_confirmation_incomplete", err instanceof Error && allowed.includes(err.message) ? err.message : "verification_or_processing")
    return NextResponse.json({ error: "payku_confirmation_incomplete" }, { status: 503 })
  }
}
