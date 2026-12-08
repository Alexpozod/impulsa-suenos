import { NextResponse } from "next/server"
import { MercadoPagoConfig, Payment } from "mercadopago"
import { createClient } from "@supabase/supabase-js"
import { verifyMercadoPagoPaymentSignature } from "@/lib/payments/verifyMercadoPagoPaymentSignature"

export const runtime = "nodejs"

import { sendAlert } from "@/lib/alerts/sendAlert"
import { sendNotification } from "@/lib/notifications/sendNotification"
import { trackEvent } from "@/lib/analytics/trackEvent"


const client = new MercadoPagoConfig({
  accessToken: process.env.MERCADOPAGO_ACCESS_TOKEN!,
})

const paymentClient = new Payment(client)

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  try {

    console.log("🔥 WEBHOOK HIT")

    const secret = process.env.WEBHOOK_SECRET
    if (!secret) {
      console.error("Crowdfunding webhook secret missing")
      return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 })
    }
    const url = new URL(req.url)
    const paymentId = verifyMercadoPagoPaymentSignature(url, req.headers, secret)
    if (!paymentId) {
      return NextResponse.json({ error: "invalid_signature" }, { status: 401 })
    }

    const rawBody = await req.text()
    let body: any
    try { body = JSON.parse(rawBody) } catch {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 })
    }
    const topic = url.searchParams.get("type") || body?.type
    if (topic && topic !== "payment") return NextResponse.json({ ok: true })
    if (body?.data?.id != null && String(body.data.id) !== paymentId) {
      return NextResponse.json({ error: "payment_id_mismatch" }, { status: 400 })
    }

    console.log("🆔 PAYMENT ID:", paymentId)

    const eventId = `mp_${paymentId}`

    const { data: existingEvent, error: eventError } = await supabase
      .from("webhook_events")
      .select("id")
      .eq("event_id", eventId)
      .maybeSingle()

    if (eventError) return NextResponse.json({ error: "event_lookup_failed" }, { status: 503 })
    // An event marker alone cannot prove that the accounting transaction succeeded.
   
    await supabase.from("webhook_logs").insert({
      payment_id: paymentId,
      payload: { received: true },
      status: "received"
    })

    const { data: existingPayment, error: existingPaymentError } = await supabase
      .from("payments")
      .select("*")
      .eq("payment_id", String(paymentId))
      .maybeSingle()

    if (existingPaymentError) return NextResponse.json({ error: "payment_lookup_failed" }, { status: 503 })

    // 🔥 FIX DB FALLBACK
    let dbRef = existingPayment?.ref || null
    let dbSource = existingPayment?.source || null

    let payment

    try {

  payment = await paymentClient.get({
    id: paymentId
  })

} catch (error) {

  console.warn("⚠️ MP no disponible aún")

  return NextResponse.json(
    {
      error: "payment_not_ready"
    },
    {
      status: 500
    }
  )
}

    if (!payment || payment.status !== "approved") {
      console.log("⏳ PAYMENT NO APROBADO")
      return NextResponse.json({ ok: true })
    }

    const total = Number(payment.transaction_amount)
    const tip = Number(payment.metadata?.tip ?? 0)
    const donation = total - tip
    const expectedDonation = Number(payment.metadata?.amount)

    if (payment.currency_id !== "CLP" ||
        !Number.isSafeInteger(total) || !Number.isSafeInteger(tip) ||
        !Number.isSafeInteger(expectedDonation) ||
        tip < 0 || tip > 1000000 || donation < 100 || donation > 10000000 ||
        expectedDonation !== donation) {
      console.error("Crowdfunding payment amount or currency validation failed")
      return NextResponse.json({ error: "payment_amount_mismatch" }, { status: 422 })
    }

    const campaign_id = payment.metadata?.campaign_id
    if (typeof campaign_id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(campaign_id) ||
        payment.external_reference !== campaign_id) {
      return NextResponse.json({ error: "campaign_reference_mismatch" }, { status: 422 })
    }
    if (existingPayment && (existingPayment.campaign_id !== campaign_id ||
        Number(existingPayment.amount) !== donation || Number(existingPayment.tip ?? 0) !== tip)) {
      return NextResponse.json({ error: "existing_payment_mismatch" }, { status: 409 })
    }
    const donor_email =
  payment.metadata?.donor_email ||
  payment.payer?.email ||
  null


    // 🔥 OBTENER CAMPAÑA (ANTES DE USAR creator_email)
const { data: campaign, error: campaignError } = await supabase
  .from("campaigns")
  .select("title, user_email, type")
  .eq("id", campaign_id)
  .maybeSingle()

if (campaignError || !campaign?.user_email || campaign.type !== "crowdfunding") {
  return NextResponse.json({ error: "campaign_lookup_failed" }, { status: 503 })
}

const creator_email = campaign.user_email
const campaignTitle = campaign.title || "Tu campaña"

    // 🔥 FIX FINAL COMPLETO (AQUÍ ESTABA EL ERROR REAL)
    const referrer =
      payment.metadata?.referrer ||
      payment.metadata?.ref ||
      dbRef ||
      null

    const source =
      payment.metadata?.traffic_source ||
      payment.metadata?.source ||
      dbSource ||
      "direct"

    const donor_name =
      payment.metadata?.donor_name ||
      [payment.payer?.first_name, payment.payer?.last_name]
        .filter(Boolean)
        .join(" ") ||
      donor_email?.split("@")[0] ||
      "Donador"

    const message =
      payment.metadata?.message ||
      payment.metadata?.message_text ||
      ""

    let fee_mp = Number(payment.fee_details?.[0]?.amount || 0)
    if (!fee_mp) fee_mp = Math.round(donation * 0.0415)
    if (!Number.isFinite(fee_mp) || fee_mp < 0) {
      return NextResponse.json({ error: "invalid_provider_fee" }, { status: 422 })
    }

    const { data: recorded, error: recordError } = await supabase.rpc("crowdfunding_record_confirmed_payment", {
      p_payment_id: String(paymentId),
      p_campaign_id: campaign_id,
      p_user_email: creator_email,
      p_amount: donation,
      p_fee_mp: fee_mp,
      p_tip: tip,
      p_donor_email: donor_email,
      p_ref: referrer,
      p_source: source,
      p_metadata: {
        total, donation, tip,
        receipt_hash: typeof payment.metadata?.receipt_hash === "string" && /^[0-9a-f]{64}$/.test(payment.metadata.receipt_hash) ? payment.metadata.receipt_hash : null,
        donor_name, donor_email, message, referrer, source
      }
    })
    if (recordError || !recorded?.ok) {
      console.error("crowdfunding_payment_transaction_failed", recordError?.code, recordError?.message)
      return NextResponse.json({ error: "payment_processing_failed" }, { status: 503 })
    }

    // Only one concurrent request may claim the existing notification flag.
    const { data: claimed, error: claimError } = await supabase.from("payments")
      .update({ notified: true }).eq("payment_id", String(paymentId))
      .or("notified.eq.false,notified.is.null").select("id").maybeSingle()
    if (claimError) return NextResponse.json({ error: "notification_claim_failed" }, { status: 503 })
    if (claimed) {
            await sendNotification({
        user_email: creator_email,
        type: "donation_received",
        title: "💰 Nueva donación recibida",
        message: `Recibiste una donación de $${Number(donation).toLocaleString()} en "${campaignTitle}"`,
        metadata: {
          amount: donation,
          campaign_title: campaignTitle,
          donor_name,
          message
        },
        sendEmail: true
      })



console.log("🔥 ENTRANDO EMAIL DONADOR")

      if (donor_email && donor_email !== creator_email) {
  await sendNotification({
    user_email: donor_email,
    type: "donation",
    title: "🙏 Gracias por tu donación",
    message: `Gracias por donar $${Number(donation).toLocaleString()} a "${campaignTitle}"`,
    metadata: {
  campaign_id,
  campaign_title: campaignTitle,
  amount: donation,
  donor_name,
  share_url: `${process.env.NEXT_PUBLIC_APP_URL}/campaign/${campaign_id}`
},
    sendEmail: true // 🔥 evita duplicado
  })
}

}
// Accounting and both wallets have already committed together.
if (!existingEvent) {
try {

  await trackEvent({
    event_type: "payment_success",

    campaign_id,

    payment_id: String(paymentId),

    user_email: donor_email,

    source,
    referrer,

    metadata: {
      amount: donation,
      tip,
      total,

      provider: "mercadopago",

      donor_name,

      has_message: !!message
    }
  })

} catch (err) {

  console.error("payment_success tracking error:", err)

}

await supabase.from("webhook_logs").insert({
  payment_id: paymentId,
  payload: { success: true },
  status: "approved"
})

const { error: markerError } = await supabase.from("webhook_events").insert({
  event_id: eventId,
  payload: { type: "payment", processed: true },
  created_at: new Date().toISOString()
})
if (markerError && markerError.code !== "23505") {
  return NextResponse.json({ error: "event_marker_failed" }, { status: 503 })
}
}

console.log("🔥 FINAL WEBHOOK")
console.log("✅ PAYMENT PROCESADO")

return NextResponse.json({ ok: true })

} catch (error) {

    console.error("🔥 WEBHOOK ERROR:", error)

    await sendAlert({
      title: "Webhook error",
      message: "Error procesando pago",
      data: { error }
    })

    return NextResponse.json({ error: "webhook_processing_failed" }, { status: 503 })
  }
}