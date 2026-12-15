import { guardRaffleAdminRequest } from "@/lib/raffles/auth/guardRaffleAdminRequest"
import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(
  req: NextRequest
) {
  const accessDenied = await guardRaffleAdminRequest(req)
  if (accessDenied) return accessDenied


  try {

    const body =
      await req.json()

    const {
      raffle_id,
      name,
      cost
    } = body

    if (typeof name!=="string" || !name.trim() || typeof raffle_id!=="string" ||
        !Number.isSafeInteger(cost) || cost<=0 || cost>=1e12) {
      return NextResponse.json({error:"Revisa el nombre y el costo del premio."},{status:400})
    }

    const { data, error } =
      await supabase
        .schema("raffles")
        .from("financial_extra_prizes")
        .insert({

          raffle_id,

          name,

          cost,

          active: true

        })
        .select()
        .single()

    if (error) throw error
    return NextResponse.json({

      ok: true,

      prize: data

    })

  }

  catch(error){

    console.error(error)

    return NextResponse.json(

      {

        error:
          "server_error"

      },

      {

        status:500

      }

    )

  }

}

export async function GET(
  req: NextRequest
) {
  const accessDenied = await guardRaffleAdminRequest(req)
  if (accessDenied) return accessDenied


  try {

    const raffleId =
      req.nextUrl.searchParams.get(
        "raffle_id"
      )

    if (!raffleId) {

      return NextResponse.json({

        prizes: []

      })

    }

    const {
      data
    } =
      await supabase
        .schema("raffles")
        .from("financial_extra_prizes")
        .select("*")
        .eq(
          "raffle_id",
          raffleId
        )
        .order(
          "created_at",
          {
            ascending:false
          }
        )

    return NextResponse.json({

      prizes:
        data || []

    })

  }

  catch(error){

    console.error(error)

    return NextResponse.json(

      {

        error:
          "server_error"

      },

      {

        status:500

      }

    )

  }

}