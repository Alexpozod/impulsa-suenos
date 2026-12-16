import {cookieName,seal,readPayment,pendingNotice} from "@/lib/raffles/payku/pending"
import {recoveryPrice} from "@/lib/raffles/recovery/pricing"
import { createHash } from "node:crypto"
import { NextResponse }
from "next/server"

import { z }
from "zod"

import { createClient }
from "@supabase/supabase-js"

import { requireRaffleAdmin } from "@/lib/raffles/auth/requireRaffleAdmin"
import { createPaykuPayment } from "@/lib/raffles/payku/transaction"


import { trackEvent }
from "@/lib/raffles/analytics/trackEvent"

import { reserveTickets }
from "@/lib/raffles/tickets/reserveTickets"

import { releaseExpiredReservations }
from "@/lib/raffles/tickets/releaseExpiredReservations"

import { releaseOrderReservations }
from "@/lib/raffles/tickets/releaseOrderReservations"

import { processQuote }
from "@/lib/raffles/business/processQuote"

import { createQuoteSnapshot }
from "@/lib/raffles/business/createQuoteSnapshot"

export const runtime = "nodejs"

const supabase =
  createClient(

    process.env
      .NEXT_PUBLIC_SUPABASE_URL!,

    process.env
      .SUPABASE_SERVICE_ROLE_KEY!
  )

const blockedEmailDomains = [

  "mailinator.com",

  "guerrillamail.com",

  "yopmail.com",

  "temp-mail.org",

  "10minutemail.com",

  "sharklasers.com"

]

const schema = z.object({

  raffle_id:
    z.string().uuid(),

  quantity:
  z.number()
    .int()
    .min(1)
    .max(20),

  buyer_email:
    z.string().email(),

  buyer_name:
    z.string().min(2),

    buyer_phone:
    z.string().optional(),

  student_debt_amount_clp:
    z.number()
      .int()
      .positive()
      .max(999999999999),

  source:
    z.string().optional(),

  referrer:
    z.string().optional(),

  utm_source:
    z.string().optional(),

  utm_medium:
    z.string().optional(),

  utm_campaign:
    z.string().optional(),

  utm_content:
    z.string().optional(),

  utm_term:
    z.string().optional(),

  visitId: z.string().uuid().optional().catch(undefined),
  expectedTotal: z.number().int().nonnegative().optional(),
  expectedTickets: z.number().int().positive().optional(),
  commercialCode: z.string().trim().toUpperCase().optional()

})

export async function POST(
  req: Request
) {

  try {

    /* =========================================
       ATOMIC CHECKOUT RATE LIMIT (10/IP/MINUTE)
    ========================================= */

    const forwardedFor =
      req.headers.get("x-vercel-forwarded-for") ||
      req.headers.get("x-forwarded-for") ||
      req.headers.get("x-real-ip") ||
      "unknown"

    const ip = forwardedFor.split(",")[0].trim() || "unknown"
    const ipHash = createHash("sha256").update(ip).digest("hex")

    const { data: allowed, error: limiterError } = await supabase
      .schema("raffles")
      .rpc("claim_checkout_request", { p_ip_hash: ipHash })

    if (limiterError || allowed === null) {
      console.error("raffles_checkout_throttle_failed", limiterError?.code)
      return NextResponse.json({ error: "server_error" }, { status: 503 })
    }

    if (allowed !== true) {
      return NextResponse.json({ error: "rate_limit" }, { status: 429 })
    }

    const configuredProvider = process.env.RAFFLES_PAYMENT_PROVIDER
    const production = process.env.VERCEL_ENV === "production"
    const pilot = req.headers.get("x-raffles-pilot") === "payku"
    if (pilot) {
      if (!production || configuredProvider !== "payku") {
        return NextResponse.json({ error: "pilot_disabled" }, { status: 403 })
      }
      const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]
      if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
      const { data, error } = await supabase.auth.getUser(token)
      if (error || !data.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
      try {
        await requireRaffleAdmin({ user_id: data.user.id })
      } catch {
        return NextResponse.json({ error: "raffle_admin_required" }, { status: 403 })
      }
    }
    if (configuredProvider !== (production ? "payku" : "payku-sandbox")) {
      return NextResponse.json({ error: "gateway_unavailable" }, { status: 503 })
    }
    const provider = "payku"

    /* =========================================
       CLEANUP EXPIRED RESERVATIONS
    ========================================= */

    await releaseExpiredReservations()

    /* =========================================
       PARSE BODY
    ========================================= */

    const body =
      await req.json()

    const parsed =
      schema.safeParse(body)

    if (!parsed.success) {

      return NextResponse.json(
        {
          error: "invalid_input"
        },
        {
          status: 400
        }
      )
    }

    const {

  raffle_id,
  quantity,

    buyer_email,
  buyer_name,
  buyer_phone,

  student_debt_amount_clp,

  source,
  referrer,

  utm_source,
  utm_medium,
  utm_campaign,
  utm_content,
  utm_term,

  commercialCode

} = parsed.data

/* =========================================
   BLOCK TEMP EMAILS
========================================= */

const emailDomain =
  buyer_email
    .split("@")[1]
    ?.toLowerCase()

if (
  emailDomain &&
  blockedEmailDomains.includes(
    emailDomain
  )
) {

  return NextResponse.json(

    {
      error:
        "invalid_email"
    },

    {
      status: 400
    }
  )
}

    /* =========================================
       REQUEST METADATA
    ========================================= */

    const headers =
      req.headers

    const ip_address =
      headers.get("x-forwarded-for") ||
      headers.get("x-real-ip") ||
      "unknown"

    const user_agent =
      headers.get("user-agent") ||
      "unknown"

    /* =========================================
       LOAD RAFFLE
    ========================================= */

    const { data: raffle } =
      await supabase
        .schema("raffles")
        .from("raffles")
        .select("*")
        .eq("id", raffle_id)
        .maybeSingle()

    if (!raffle) {

      return NextResponse.json(
        {
          error: "raffle_not_found"
        },
        {
          status: 404
        }
      )
    }

    if (raffle.status !== "active") {

      return NextResponse.json(
        {
          error: "raffle_inactive"
        },
        {
          status: 400
        }
      )
    }

    /* =========================================
       EXISTING PENDING ORDER
    ========================================= */

    const secret=process.env.SUPABASE_SERVICE_ROLE_KEY!
    const saved=readPayment(req,raffle_id,secret,production)
    const pendingOrder=async()=>{
      const {data,error}=await supabase.schema("raffles").from("orders")
        .select("id,created_at").eq("raffle_id",raffle_id).eq("buyer_email",buyer_email)
        .eq("status","pending").gte("created_at",new Date(Date.now()-900000).toISOString())
        .order("created_at",{ascending:false}).limit(1).maybeSingle()
      if(error)throw error
      return data
    }
    const existingOrder=await pendingOrder()
    if(existingOrder)return NextResponse.json(pendingNotice(existingOrder,saved),{status:409})

    /* =========================================
QUOTE ENGINE
========================================= */

const baseQuote =
await processQuote({

    raffleId:
        raffle_id,

    quantity,

    tracking: {

    source,

    referrer,

    commercialCode:
      commercialCode ?? undefined,

        utm_source,

        utm_medium,

        utm_campaign,

        utm_content,

        utm_term,

        ip:
            ip_address,

        userAgent:
            user_agent

    }

})

const {quote,cartId,mismatch}=pilot?{quote:baseQuote,cartId:null,mismatch:false}:await recoveryPrice(req,baseQuote,buyer_email)
if(mismatch)return NextResponse.json({error:"recovery_email"},{status:409})
const totalCLP =
  quote.total

    if ((commercialCode && !quote.coupon && !quote.affiliate && !quote.referral) ||
        (parsed.data.expectedTotal != null && parsed.data.expectedTotal !== totalCLP) ||
        (parsed.data.expectedTickets != null && parsed.data.expectedTickets !== quote.finalQuantity)) {
      return NextResponse.json({ error: "quote_changed" }, { status: 409 })
    }
    if (pilot && (quantity !== 1 || !Number.isSafeInteger(totalCLP) || totalCLP <= 0 || totalCLP > 1500)) {
      return NextResponse.json({ error: "pilot_amount_limit" }, { status: 422 })
    }
  
    /* =========================================
       CREATE ORDER
    ========================================= */

    const {
  data: order,
  error: orderError
} =
      await supabase
        .schema("raffles")
        .from("orders")
        .insert({

          raffle_id,

          buyer_name,

          buyer_email,

                    buyer_phone,

          student_debt_amount_clp,

          quantity,

          metadata: {

  ...(cartId?{recoveryCart:cartId}:{}),
  quote:
    createQuoteSnapshot(
      quote
    ),

  tracking: {
    visitId: parsed.data.visitId ?? null,

    commercialCode:
      commercialCode ?? null,

    source:
      source ?? null,

    referrer:
      referrer ?? null,

    utm_source:
      utm_source ?? null,

    utm_medium:
      utm_medium ?? null,

    utm_campaign:
      utm_campaign ?? null,

    utm_content:
      utm_content ?? null,

    utm_term:
      utm_term ?? null

},

commercialType:
    quote.metadata?.commercialType ?? null,

commercialRuleSource:
    quote.metadata?.commercialRuleSource ?? null,

},

          subtotal_clp:
            totalCLP,

          total_clp:
            totalCLP,

          currency:
            "CLP",

          status:
            "pending",

          source:
            source || "direct",

          referrer:
            referrer || null,

          utm_source:
            utm_source || null,

          utm_medium:
            utm_medium || null,

          utm_campaign:
            utm_campaign || null,

          utm_content:
            utm_content || null,

          utm_term:
            utm_term || null,

          ip_address,

          user_agent

        })
        .select()
        .single()

    if (orderError?.message==="pending_order_exists"){
      return NextResponse.json(pendingNotice(await pendingOrder(),saved),{status:409})
    }
    if (orderError?.message === "recovery_unavailable") return NextResponse.json({error:"quote_changed"},{status:409})
    if (orderError?.message === "coupon_unavailable") {
    return NextResponse.json({ error: "coupon_unavailable" }, { status: 409 })
  }
  if (orderError || !order) {

  console.error(
    "ORDER INSERT ERROR",
    orderError
  )

  return NextResponse.json(
    {
      error: "order_error"
    },
    {
      status: 500
    }
  )
}

    /* =========================================
       RESERVE TICKETS
    ========================================= */

    let reservedUntil: string
    try {

  const reservations = await reserveTickets({

    raffle_id,

    order_id:
      order.id,

    buyer_email,

    quantity:

quote.finalQuantity

  })

  reservedUntil = reservations[0].reservedUntil
} catch (reservationError) {

  console.error(
    "RESERVATION ERROR",
    reservationError
  )

  await supabase
    .schema("raffles")
    .from("orders")
    .update({

      status: "cancelled"

    })
    .eq("id", order.id)

  throw reservationError
}

    /* =========================================
       CREATE PAYMENT SESSION
    ========================================= */

    const input = { orderId: order.id, amount: totalCLP, email: buyer_email, subject: `Compra tickets ${raffle.title}` }
    let pilotFailure: string | undefined
    let checkout: Awaited<ReturnType<typeof createPaykuPayment>> | undefined
    try {
      checkout = await createPaykuPayment({ ...input, reservedUntil })
    } catch (err) {
      const reason = provider === "payku" && err instanceof Error
        ? (/^payku_[a-zA-Z0-9_]{1,100}$/.test(err.message) ? err.message :
          err.name === "TimeoutError" ? "payku_timeout" : "payku_transport")
        : "creation_failed"
      console.error("raffles_payment_creation_failed", provider, reason)
      if (pilot) pilotFailure = reason
    }
    if (!checkout?.token || !checkout.url) {
      await releaseOrderReservations(order.id)
      const { error } = await supabase.schema("raffles").from("orders")
        .update({ status: "cancelled" }).eq("id", order.id).eq("status", "pending")
      if (error) throw error
      return NextResponse.json({ error: "payment_creation_failed", pilotFailure }, { status: 502 })
    }

    /* =========================================
       CREATE PAYMENT ROW
    ========================================= */

    const {
  data: payment,
  error: paymentError
} =
  await supabase
    .schema("raffles")
    .from("payments")
    .insert({

      raffle_id,

      order_id:
        order.id,

      provider,

      provider_payment_id:
        checkout.token,

      status:
        "pending",

      amount_clp:
        totalCLP,

      metadata: { payku_rates: checkout.rates }
    })
    .select()
    .single()

if (paymentError || !payment) {

  console.error(
    "PAYMENT INSERT ERROR",
    paymentError
  )

  await releaseOrderReservations(
    order.id
  )

  await supabase
    .schema("raffles")
    .from("orders")
    .update({

      status: "cancelled"

    })
    .eq("id", order.id)

  return NextResponse.json(
    {
      error:
        "payment_insert_failed"
    },
    {
      status: 500
    }
  )
}

    /* =========================================
       ANALYTICS
    ========================================= */

    await trackEvent({

      event_type:
        "begin_checkout",

      raffle_id,

      order_id:
        order.id,

      payment_id:
        payment?.id,

      user_email:
        buyer_email,

      source,
      referrer,

      utm_source,
      utm_medium,
      utm_campaign,
      
      ip:
        ip_address,

      user_agent,

      metadata: {

        commercialCode,

        requestedQuantity:
          quote.requestedQuantity,

        bonusQuantity:
          quote.bonusQuantity,

        finalQuantity:
          quote.finalQuantity,

        amount_clp:
          totalCLP,

        total:
          totalCLP,

        currency:
          "CLP",

        provider

      }

    })

    const checkoutResponse=NextResponse.json({

  payment_id:
    payment?.id,

  order_id:
    order.id,

  redirect_url: checkout.url,
  url: checkout.url,
  provider
})
    // A browser may only resume the URL returned for its own original payment.
    const until=Date.parse(reservedUntil)
    if(!pilot && Number.isFinite(until)){
      const token=seal({id:order.id,raffle:raffle_id,url:checkout.url,until,amount:totalCLP,qty:quote.finalQuantity},secret)
      if(token.length<3800) checkoutResponse.cookies.set(cookieName(raffle_id),token,{
        httpOnly:true,secure:true,sameSite:"lax",path:"/api/raffles/create-payment",expires:new Date(until)
      })
    }
    return checkoutResponse


   } catch (error: any) {

    console.error(
      "create-payment error",
      error
    )

    return NextResponse.json(
      { error: "server_error" },
      {
        status: 500
      }
    )
  }
}
