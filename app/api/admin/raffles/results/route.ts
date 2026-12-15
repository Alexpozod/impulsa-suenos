import { NextResponse } from "next/server"
import { z } from "zod"
import { createClient } from "@supabase/supabase-js"

import { requireRaffleAdmin } from "@/lib/raffles/auth/requireRaffleAdmin"

export const runtime = "nodejs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const schema = z.object({

  raffle_id:
    z.string().uuid(),

  ticket_code:
    z.string().trim().toUpperCase().min(1),

  prize_position:
    z.number().int().min(1),

  prize_title:
    z.string().trim().min(1),

  visibility_mode:
    z.enum([
      "public",
      "hidden"
    ])
    .optional()

})

export async function GET(
  req: Request
) {

  try {

    const authHeader =
      req.headers.get(
        "authorization"
      )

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
    } =
      await supabase.auth
        .getUser(token)

    if (
      userError ||
      !user
    ) {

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

      user_id:
        user.id

    })

    const {
      searchParams
    } =
      new URL(req.url)

    const raffle_id =
      searchParams.get(
        "raffle_id"
      )

    if (!raffle_id) {

      return NextResponse.json(
        {
          error:
            "raffle_id_required"
        },
        {
          status: 400
        }
      )
    }

    const {
      data: results,
      error
    } =
      await supabase
        .schema("raffles")
        .from("raffle_results")
        .select("*")
        .eq(
          "raffle_id",
          raffle_id
        )
        .order(
          "prize_position",
          {
            ascending: true
          }
        )

    if (error) {

      console.error(error)

      return NextResponse.json(
        {
          error:
            "results_load_failed"
        },
        {
          status: 500
        }
      )
    }

    const db = supabase.schema("raffles")
    const [closing, list] = await Promise.all([
      db.from("sales_closings_v1").select("closed_at,totals").eq("raffle_id",raffle_id).maybeSingle(),
      db.from("draw_exports_v1").select("list_hash,entry_count,exported_at").eq("raffle_id",raffle_id).maybeSingle()
    ])
    if (closing.error || list.error) throw new Error("closing_read_failed")
    return NextResponse.json({
      ok: true,
      closing: closing.data,
      list: list.data,
      results:
        results || []

    })

  } catch (error) {

    console.error(error)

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

export async function POST(
  req: Request
) {

  try {

    /* =========================
       AUTH
    ========================= */

    const authHeader =
      req.headers.get(
        "authorization"
      )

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
    } =
      await supabase.auth
        .getUser(token)

    if (
      userError ||
      !user
    ) {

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

      user_id:
        user.id

    })

    /* =========================
       BODY
    ========================= */

    const body =
      await req.json()

    const parsed =
      schema.safeParse(body)

    if (!parsed.success) {

      return NextResponse.json(
        {
          error:
            "invalid_input"
        },
        {
          status: 400
        }
      )
    }

    const {

      raffle_id,
      ticket_code,
      prize_position,
      prize_title,
      visibility_mode =
        "hidden"

    } = parsed.data

    const {data:ticket,error:lookupError}=await supabase.schema("raffles")
      .from("draw_entries_v1").select("id,ticket_code,ticket_number,buyer_name,buyer_email,buyer_phone")
      .eq("raffle_id",raffle_id).eq("ticket_code",ticket_code).maybeSingle()
    if (lookupError) throw lookupError
    if (!ticket) return NextResponse.json({error:"Código no habilitado para este sorteo finalizado."},{status:409})
    const {buyer_name:winner_name,buyer_email:winner_email,buyer_phone:winner_phone}=ticket

    /* =========================
       CREATE RESULT
    ========================= */

    const {
      data: result,
      error:
        resultError
    } =
      await supabase
        .schema("raffles")
        .from("raffle_results")
        .insert({

          raffle_id,

          ticket_inventory_id:
            ticket.id,

          ticket_code:
            ticket.ticket_code,

          ticket_number:
            String(
              ticket.ticket_number
            ),

          prize_position,

          prize_title,

          winner_name,

          winner_email,

          winner_phone,

          visibility_mode,

          created_by:
            user.id

        })
        .select()
        .single()

    if (resultError || !result) {
      const msg=resultError?.message
      const reason=resultError?.code==="23505" || msg==="draw_ineligible" ? "El ticket o la posición ya se registró." :
        msg==="draw_export_required" ? "Primero descarga la lista oficial de AppSorteos." :
        "No se pudo validar el listado. Revisa el cierre y la exportación."
      return NextResponse.json({error:reason},{status:409})
    }

    return NextResponse.json({

      ok: true,

      result

    })

  } catch (error) {

    console.error(
      "raffle result error",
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