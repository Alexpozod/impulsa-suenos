import { reportFees } from "@/lib/raffles/admin/reportFees"
import { NextResponse }
from "next/server"

import { createClient }
from "@supabase/supabase-js"

import { requireRaffleAdmin }
from "@/lib/raffles/auth/requireRaffleAdmin"

export const runtime = "nodejs"

const supabase =
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

export async function GET(
  req: Request,
  context: {
    params: Promise<{
      id: string
    }>
  }
) {

  try {

    /* =========================
       AUTH
    ========================= */

    const authHeader =
      req.headers.get(
        "authorization"
      )

    const token =
      authHeader?.replace(
        "Bearer ",
        ""
      )

    if (!token) {

      return NextResponse.json(
        {
          error: "unauthorized"
        },
        {
          status: 401
        }
      )
    }

    const {
      data: { user }
    } =
      await supabase.auth
        .getUser(token)

    if (!user) {

      return NextResponse.json(
        {
          error: "unauthorized"
        },
        {
          status: 401
        }
      )
    }

    await requireRaffleAdmin({

  user_id: user.id

})

    const { id: raffle_id } =
  await context.params

    /* =========================
       RAFFLE
    ========================= */

    const {
      data: raffle
    } =
      await supabase
        .schema("raffles")
        .from("raffles")
        .select("*")
        .eq("id", raffle_id)
        .single()

    /* =========================
   ORDERS
========================= */

const {
  data: orders
} =
  await supabase
    .schema("raffles")
    .from("orders")
    .select(`
      id,
      buyer_name,
      buyer_email,
      quantity,
      total_clp,
      status,
      created_at,
      source,
      utm_campaign,
      ip_address
    `)
    .eq("raffle_id", raffle_id)
    .order(
      "created_at",
      {
        ascending: false
      }
    )
    .limit(100)

    /* =========================
   PAYMENTS
========================= */

const {
  data: payments
} =
  await supabase
    .schema("raffles")
    .from("payments")
    .select(`
  id,
  order_id,
  provider,
  provider_payment_id,
  status,
  amount_clp,
  provider_fee,
  created_at
`)
    .eq("raffle_id", raffle_id)
    .order(
      "created_at",
      {
        ascending: false
      }
    )
    .limit(100)

    /* =========================
   TICKET COUNTS
========================= */

const [
  paidTicketsResult,
  reservedTicketsResult,
  availableTicketsResult,
  totalTicketsResult
] = await Promise.all([

  supabase
    .schema("raffles")
    .from("ticket_inventory")
    .select("*", {
      count: "exact",
      head: true
    })
    .eq("raffle_id", raffle_id)
    .eq("status", "paid"),

  supabase
    .schema("raffles")
    .from("ticket_inventory")
    .select("*", {
      count: "exact",
      head: true
    })
    .eq("raffle_id", raffle_id)
    .eq("status", "reserved"),

  supabase
    .schema("raffles")
    .from("ticket_inventory")
    .select("*", {
      count: "exact",
      head: true
    })
    .eq("raffle_id", raffle_id)
    .eq("status", "available"),

  supabase
    .schema("raffles")
    .from("ticket_inventory")
    .select("*", {
      count: "exact",
      head: true
    })
    .eq("raffle_id", raffle_id)

])

const {
  count: winnerTicketsCount
} =
  await supabase
    .schema("raffles")
    .from("ticket_inventory")
    .select("*", {
      count: "exact",
      head: true
    })
    .eq("raffle_id", raffle_id)
    .eq("status", "winner")

const winnerTickets =
  winnerTicketsCount || 0

const paidTickets =
  (paidTicketsResult.count || 0)
  +
  winnerTickets

const reservedTickets =
  reservedTicketsResult.count || 0

const availableTickets =
  availableTicketsResult.count || 0

const totalTickets =
  totalTicketsResult.count || 0

/* =========================
   ANALYTICS COUNTS
========================= */

const {data: summary,error: summaryError} = await supabase.schema("raffles")
  .rpc("admin_metrics_v1",{p_raffle:raffle_id,p_scope:"sales"})
if (summaryError || !summary) throw summaryError || new Error("metrics_unavailable")

const {
  data: tickets
} =
  await supabase
    .schema("raffles")
    .from("ticket_inventory")
    .select(`
      id,
      ticket_code,
      ticket_number,
      buyer_email,
      status,
      created_at
    `)
    .eq("raffle_id", raffle_id)
    .order(
      "ticket_number",
      {
        ascending: true
      }
    )
    .limit(500)

    /* =========================
       LEDGER
    ========================= */

    const {
      data: ledger
    } =
      await supabase
        .schema("raffles")
        .from("ledger")
        .select("*")
        .eq("raffle_id", raffle_id)
        .order(
          "created_at",
          {
            ascending: false
          }
        )
        .limit(50)

    /* =========================
       FRAUD
    ========================= */

    const fraudOrders =
      (orders || []).map(order => {

        const flags: string[] = []

        if (
          Number(order.quantity) >= 20
        ) {
          flags.push(
            "high_ticket_volume"
          )
        }

        if (
          !order.ip_address
        ) {
          flags.push(
            "missing_ip"
          )
        }

        return {

          ...order,

          risk_flags: flags,

          risk_level:
            flags.length >= 2
              ? "high"
              : flags.length === 1
              ? "medium"
              : "low"
        }
      })

    /* =========================
       METRICS
    ========================= */

    return NextResponse.json({
      ok:true, raffle,
      metrics: {
        ...summary,
        payments: summary.beginCheckout,
        purchasedTickets: summary.tickets,
        tickets:
  totalTickets,

paidTickets:
  paidTickets,

reservedTickets:
  reservedTickets,

availableTickets:
  availableTickets,

        fraudHigh:

          fraudOrders.filter(
            o =>
              o.risk_level === "high"
          ).length

      },

      orders:
        orders || [],

      payments:
        await reportFees(supabase,payments),

      tickets:
        tickets || [],

      ledger:
        ledger || [],

      fraud:
        fraudOrders

    })

  } catch (error) {

    console.error(error)

    return NextResponse.json(
      {
        error: "server_error"
      },
      {
        status: 500
      }
    )
  }
}