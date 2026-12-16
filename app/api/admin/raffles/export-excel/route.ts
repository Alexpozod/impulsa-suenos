import { drawParticipants } from "@/lib/raffles/admin/drawParticipants"
import { readExport } from "@/lib/raffles/admin/readExport"
import crypto from "crypto"

import { raffleWorkbook } from "@/lib/raffles/admin/raffleWorkbook"

import { NextResponse }
from "next/server"

import { z }
from "zod"

import { createClient }
from "@supabase/supabase-js"

import { requireRaffleAdmin }
from "@/lib/raffles/auth/requireRaffleAdmin"

export const runtime = "nodejs"

const supabase =
  createClient(

    process.env
      .NEXT_PUBLIC_SUPABASE_URL!,

    process.env
      .SUPABASE_SERVICE_ROLE_KEY!
  )

const schema = z.object({

  raffle_id:
    z.string().uuid(),

  export_type:
    z.enum([
      "tickets",
      "financial",
      "full"
    ])
    .optional()

})

export async function POST(
  req: Request
) {

  try {

    /* =========================================
       RAFFLE ADMIN AUTH
    ========================================= */

    const authHeader =
  req.headers.get("authorization")

if (!authHeader) {

  return NextResponse.json(
    {
      error: "unauthorized"
    },
    {
      status: 401
    }
  )
}

const token =
  authHeader.replace(
    "Bearer ",
    ""
  )

const {
  data: { user },
  error: userError
} = await supabase.auth.getUser(
  token
)

if (userError || !user) {

  return NextResponse.json(
    {
      error: "invalid_user"
    },
    {
      status: 401
    }
  )
}

await requireRaffleAdmin({

  user_id: user.id,

  allowed_roles: [
    "raffle_admin"
  ]
})

    /* =========================================
       BODY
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
  export_type = "tickets"
} = parsed.data

    /* =========================================
       LOAD RAFFLE
    ========================================= */

    const { data: raffle } =
      await supabase
        .schema("raffles")
        .from("raffles")
        .select(`
          id,
          title,
          slug,
          status,
          end_date
        `)
        .eq("id", raffle_id)
        .maybeSingle()

    if (!raffle) {

      return NextResponse.json(
        {
          error:
            "raffle_not_found"
        },
        {
          status: 404
        }
      )
    }

    if (raffle.status !== "ended") {

      return NextResponse.json(
        {
          error:
            "raffle_not_ended"
        },
        {
          status: 400
        }
      )
    }

    /* =========================================
       LOAD VALID TICKETS
    ========================================= */

    const draw = await drawParticipants(supabase,raffle_id).catch((err:unknown)=>({
      error:err instanceof Error ? err.message : "Error al cargar participaciones."
    }))
    if ("error" in draw) return NextResponse.json({error:draw.error},{status:409})
    const {tickets}=draw

/* =========================================
   LOAD FINANCIAL DATA
========================================= */

let orders: any[] = []

let payments: any[] = []

let ledger: any[] = []

if (
  export_type === "financial" ||
  export_type === "full"
) {

  const {
  data: ordersData
} =
  await readExport((start,end)=>supabase
    .schema("raffles")
    .from("orders")
    .select("*")
    .eq("raffle_id", raffle_id).order("id").range(start,end))

  orders =
    ordersData || []

  const {
  data: paymentsData
} =
  await readExport((start,end)=>supabase
    .schema("raffles")
    .from("payments")
    .select("*")
    .eq("raffle_id", raffle_id).order("id").range(start,end))

  payments =
    paymentsData || []

  const {
  data: ledgerData
} =
  await readExport((start,end)=>supabase
    .schema("raffles")
    .from("ledger")
    .select("*")
    .eq("raffle_id", raffle_id).order("id").range(start,end))

  ledger =
    ledgerData || []

}

    /* =========================================
       EXPORT HASH
    ========================================= */

        const exportPayload = {

      raffle_id,

      exported_at:
        new Date().toISOString(),

      tickets,

      list_sha256: draw.hash

    }

    const exportHash =
      crypto
        .createHash("sha256")
        .update(
          JSON.stringify(
            exportPayload
          )
        )
        .digest("hex")

    /* =========================================
       EXCEL ROWS
    ========================================= */

    const rows = tickets.map(t=>({
      ticket_code:t.ticket_code,internal_ticket_number:t.ticket_number,
      buyer_name:t.buyer_name,buyer_email:t.buyer_email,buyer_phone:t.buyer_phone,
      student_debt_amount_clp:t.student_debt_amount_clp,maximum_payable_clp:t.maximum_payable_clp,
      order_id:t.order_id,payment_id:t.payment_id,created_at:t.created_at,
      entry_type:t.entry_type,ordered_quantity:t.quantity,bonus_per_order:t.bonus,
      total_per_order_clp:t.total_clp,coupon:t.coupon
    }))

    const buffer = await raffleWorkbook({
      raffle_title: raffle.title,
      raffle_slug: raffle.slug,
      raffle_status: raffle.status,
      raffle_end_date: raffle.end_date,
      exported_at: exportPayload.exported_at,
      export_hash: exportHash,
      list_sha256: draw.hash,
      valid_tickets: tickets.length
    }, rows, export_type === "tickets" ? undefined : { orders, payments, ledger })

    return new Response(buffer, {

      status: 200,

      headers: {

        "Cache-Control":"private, no-store",
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",

        "Content-Disposition":
          `attachment; filename="${raffle.slug}-official-export.xlsx"`

      }

    })

  } catch (error) {

    console.error(
      "export excel error",
      error
    )

    return NextResponse.json(
      {
        error:
          "server_error"
      },
      {
        status: 500
      }
    )
  }
}