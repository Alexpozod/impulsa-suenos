import { drawParticipants } from "@/lib/raffles/admin/drawParticipants"

import crypto from "crypto"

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
  format:z.enum(["json","appsorteos"]).optional()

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
      raffle_id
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
          created_at,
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

    /* =========================================
       VALIDATE STATE
    ========================================= */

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
    if (parsed.data.format==="appsorteos") {
      const {data:n,error:recordError}=await supabase.schema("raffles").rpc("record_draw_export_v1",{
        rid:raffle_id,digest_hex:draw.hash,actor:user.id
      })
      if (recordError || Number(n)!==tickets.length) return NextResponse.json({error:"No se pudo confirmar el listado. Revisa el cierre y vuelve a exportar."},{status:409})
      return new Response(draw.body,{headers:{
        "Content-Type":"text/plain; charset=utf-8","Cache-Control":"private, no-store",
        "Content-Disposition":'attachment; filename="appsorteos-'+raffle_id+'.txt"',
        "X-List-SHA256":draw.hash,"X-Ticket-Count":String(tickets.length)
      }})
    }

    /* =========================================
       EXPORT SNAPSHOT
    ========================================= */

    const exportPayload = {
      list_sha256:draw.hash,

      exported_at:
        new Date().toISOString(),

      raffle: {

        id:
          raffle.id,

        title:
          raffle.title,

        slug:
          raffle.slug,

        status:
          raffle.status,

        end_date:
          raffle.end_date

      },

      totals: {

        valid_tickets:
          tickets?.length || 0

      },

            tickets:
        tickets

    }

    /* =========================================
       GENERATE HASH
    ========================================= */

    const exportHash =
      crypto
        .createHash("sha256")
        .update(
          JSON.stringify(
            exportPayload
          )
        )
        .digest("hex")

    return NextResponse.json({

      ok: true,

      export_hash:
        exportHash,

      export:
        exportPayload

    })

  } catch (error) {

    console.error(
      "raffle export error",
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