import {recoveryPrice} from "@/lib/raffles/recovery/pricing"
import { NextResponse } from "next/server"

import { calculateQuote }
from "@/lib/raffles/quote/calculateQuote"

export const runtime = "nodejs"

export async function POST(
  req: Request
) {

  try {

    const body =
      await req.json()

    const {

      raffle_id,

      commercialCode

    } = body

    const quantities =

      [1,3,5]

    const packs =

      await Promise.all(

        quantities.map(

          quantity =>

            calculateQuote({

              raffleId:
                raffle_id,

              quantity,

              commercialCode

            }).then(async q=>(await recoveryPrice(req,q)).quote)

        )

      )

    return NextResponse.json({

      ok:true,

      packs: packs.map(pack => ({
        ...pack,
        affiliate: pack.affiliate ? { code: pack.affiliate.code } : null
      }))
    })
  } catch {
    return NextResponse.json({ error: "quote_unavailable" }, { status: 500 })
  }
}
