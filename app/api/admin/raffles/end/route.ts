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
    z.string().uuid()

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

    const {data,error} = await supabase.schema("raffles").rpc("close_sales_v1", {
      rid: raffle_id, actor: user.id
    })
    if (error || !data?.ok) {
      const reasons: Record<string,string> = {
        invalid_raffle_state: "Actualiza la página y revisa el estado del sorteo.",
        sales_pending: "Hay órdenes, reservas o pagos en curso. Espera su resolución antes del cierre.",
        sales_unbalanced: "Revisa la cuadratura de pagos, comisiones y tickets antes de cerrar.",
        draw_inconsistent: "La lista de participaciones no coincide con las órdenes. Revisa los tickets."
      }
      return NextResponse.json({error:reasons[error?.message ?? ""] ?? "No se pudo confirmar el cierre. Actualiza la página."},{status:409})
    }
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({error:"No se pudo completar el cierre."},{status:500})
  }
}
