import { NextResponse } from "next/server"
import { z } from "zod"
import { createPayment } from "@/lib/payments/provider"
import { createClient } from "@supabase/supabase-js"
import { trackEvent } from "@/lib/analytics/trackEvent"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

/* =========================
   🔥 SCHEMA PRO (EXTENDIDO)
========================= */
const paymentSchema = z.object({
  amount: z.number().int().positive().min(100).max(10000000),
  tip: z.number().int().min(0).max(1000000).optional(),
  campaign_id: z.string().min(1),

  user_email: z.string().email(),
  message: z.string().optional(),
  donor_name: z.string().optional(),
  provider: z.string().optional(),

  ref: z.string().nullable().optional(),
  source: z.string().nullable().optional()
})

export async function POST(req: Request) {
  try {

    const body = await req.json()

    const parsed = paymentSchema.safeParse(body)

    if (!parsed.success) {
      console.error("VALIDATION ERROR:", parsed.error)
      return NextResponse.json(
        { error: "Invalid input" },
        { status: 400 }
      )
    }

    const {
      amount,
      tip = 0,
      campaign_id,
      user_email,
      message = "",
      donor_name,
      ref,
      source
    } = parsed.data

    /* =========================
       🔒 VALIDAR CAMPAÑA
    ========================= */
    const { data: campaign } = await supabase
      .from("campaigns")
      .select("id, status, user_email")
      .eq("id", campaign_id)
      .eq("type", "crowdfunding")
      .maybeSingle()

    if (!campaign) {
      return NextResponse.json(
        { error: "campaign_not_found" },
        { status: 404 }
      )
    }

    if (campaign.status !== "active") {
      return NextResponse.json(
        { error: "campaign_frozen" },
        { status: 403 }
      )
    }

    /* =========================
       🧠 NORMALIZACIÓN DONADOR
    ========================= */
    let safeDonorName = "Donador"

    if (donor_name && donor_name.trim().length > 0) {
      safeDonorName = donor_name.trim()
    }

const safeMessage = message
  .trim()
  .slice(0, 500)

    const provider = "mercadopago"

    /* =========================
       🔥 TRACKING REAL
    ========================= */
    const referrer = ref || null
    const finalSource = source || "web"

    /* =========================
       🚀 CREATE PAYMENT
    ========================= */
    const result = await createPayment({
      amount,
      tip,
      campaign_id,
      user_email,
      provider,
      message: safeMessage,
      donor_name: safeDonorName,

      metadata: {
  source: finalSource,
  created_at: new Date().toISOString(),
  ref: referrer,
  referrer: referrer,
  traffic_source: finalSource,

  donor_email: user_email // 👈 ESTE ES EL FIX
}
    })


try {

  await trackEvent({
    event_type: "begin_checkout",

    campaign_id,

    user_email,

    source: finalSource,
    referrer: referrer,

    metadata: {
      amount,
      tip,
      provider,
      has_message: safeMessage.length > 0
    }
  })

} catch (err) {

  console.error("begin_checkout tracking error:", err)

}

    // 🚨 IMPORTANTE:
    // NO enviar notificaciones ni emails aquí.
    // Todo eso se maneja en el webhook cuando el pago está confirmado.

    if (result.error) return NextResponse.json({ error: result.error }, { status: 502 })
    return NextResponse.json(result)

  } catch (error: any) {

    console.error("CREATE PAYMENT ERROR:", error)

    return NextResponse.json(
      { error: "Error creando pago" },
      { status: 500 }
    )
  }
}