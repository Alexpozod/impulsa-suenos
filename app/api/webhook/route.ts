import { NextResponse } from "next/server"
import { MercadoPagoConfig, Payment } from "mercadopago"
import { createClient } from "@supabase/supabase-js"
import { verifyMercadoPagoPaymentSignature } from "@/lib/payments/verifyMercadoPagoPaymentSignature"

export const runtime = "nodejs"

import { sendAlert } from "@/lib/alerts/sendAlert"
import { sendNotification } from "@/lib/notifications/sendNotification"
import { syncWallet } from "@/lib/wallet/syncWallet"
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

    const { data: existingEvent } = await supabase
      .from("webhook_events")
      .select("id")
      .eq("event_id", eventId)
      .maybeSingle()

    if (existingEvent) {
      console.log("⚠️ EVENT DUPLICADO")
      return NextResponse.json({ ok: true })
    }
   
    await supabase.from("webhook_logs").insert({
      payment_id: paymentId,
      payload: { received: true },
      status: "received"
    })

    const { data: existingPayment } = await supabase
      .from("payments")
      .select("*")
      .eq("payment_id", String(paymentId))
      .maybeSingle()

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
const { data: campaign } = await supabase
  .from("campaigns")
  .select("title, user_email, type")
  .eq("id", campaign_id)
  .maybeSingle()

if (!campaign?.user_email || campaign.type !== "crowdfunding") {
  console.warn("⚠️ metadata incompleta")
  return NextResponse.json({ ok: true })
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

    if (existingPayment) {
  await supabase
    .from("payments")
    .update({
      ref: referrer,
      source: source
    })
    .eq("payment_id", String(paymentId))
}

    let fee_mp = Number(payment.fee_details?.[0]?.amount || 0)

    if (!fee_mp) {
      const MP_PERCENT = 0.0415
      fee_mp = Math.round(donation * MP_PERCENT)
    }

    let PLATFORM_FIXED = 300
    let PLATFORM_PERCENT = 0.01

    try {
      const { data: config } = await supabase
        .from("platform_settings")
        .select("fee_fixed, fee_percent")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()

      if (config) {
        const fixed = Number(config.fee_fixed)
        const percent = Number(config.fee_percent)

        if (!isNaN(fixed)) PLATFORM_FIXED = fixed
        if (!isNaN(percent)) PLATFORM_PERCENT = percent
      }
    } catch {
      console.warn("⚠️ fallback config")
    }

    if (!existingPayment) {

  const { error: insertError } = await supabase
    .from("payments")
    .insert({
      payment_id: String(paymentId),
      campaign_id,

      // dueño campaña
      user_email: creator_email,

      // quien donó
      donor_email: donor_email,

      amount: donation,
      tip,
      status: "approved",
      ref: referrer,
      source: source,

      metadata: {
        total,
        donation,
        tip,
        receipt_hash: typeof payment.metadata?.receipt_hash === "string" && /^[0-9a-f]{64}$/.test(payment.metadata.receipt_hash) ? payment.metadata.receipt_hash : null,
        donor_name,
        donor_email,
        message,
        referrer,
        source
      },

      notified: false
    })

  if (insertError && insertError.code !== "23505") {
    console.error("Crowdfunding payment insert failed", insertError.code)
    return NextResponse.json({ error: "payment_insert_failed" }, { status: 503 })
  }
}

    await supabase.rpc("advisory_lock", {
      lock_key: `payment_${paymentId}`
    })

    const { error } = await supabase.rpc("process_payment_atomic", {
      p_payment_id: paymentId,
      p_campaign_id: campaign_id,
      p_user_email: creator_email,
      p_amount: donation,
      p_fee_mp: fee_mp,
      p_tip: tip,
      p_platform_fixed: PLATFORM_FIXED,
      p_platform_percent: PLATFORM_PERCENT,
      p_provider: "mercadopago"
    })

   if (error) {

    await supabase
  .from("payments")
  .update({
    status: "approved"
  })
  .eq("payment_id", String(paymentId))

  // 🔥 DUPLICADO = YA PROCESADO
  if (
    error.code === "23505" ||
    error.message?.includes("unique_payment_once")
  ) {

    console.log("✅ PAYMENT YA EXISTÍA")

    const { data: existingLedger, error: ledgerError } = await supabase
      .from("financial_ledger").select("type,campaign_id,amount,status")
      .eq("payment_id", String(paymentId))
    const expectedTypes = ["payment", "fee_mp", "fee_platform", "fee_platform_iva", "tip", "creator_net"]
    const complete = !ledgerError && expectedTypes.every(type =>
      existingLedger?.some(row => row.type === type && row.campaign_id === campaign_id && row.status === "confirmed" &&
        (type !== "payment" || Number(row.amount) === donation) &&
        (type !== "tip" || Number(row.amount) === tip))
    )
    if (!complete) {
      return NextResponse.json({ error: "ledger_verification_failed" }, { status: 503 })
    }
    // The common synchronization below runs once after a verified ledger.

  } else {

    console.error("❌ RPC ERROR:", error)

    await supabase
      .from("payments")
      .update({ status: "failed" })
      .eq("payment_id", String(paymentId))

    await sendAlert({
      title: "Error en RPC",
      message: "Fallo process_payment_atomic",
      data: { paymentId, error }
    })

    return NextResponse.json({ error: "payment_processing_failed" }, { status: 503 })
  }
}
   
   const { data: paymentRow } = await supabase
  .from("payments")
  .select("notified")
  .eq("payment_id", String(paymentId))
  .maybeSingle()

        if (!paymentRow?.notified) {
          await supabase
  .from("payments")
  .update({ notified: true })
  .eq("payment_id", String(paymentId))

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
console.log("🔥 ANTES SYNC WALLET")

await syncWallet(creator_email)
await syncWallet("platform")

console.log("🔥 ANTES WEBHOOK LOG")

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

await supabase.from("webhook_events").insert({
  event_id: eventId,
  payload: body,
  created_at: new Date().toISOString()
})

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