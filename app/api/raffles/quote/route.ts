import {recoveryPrice} from "@/lib/raffles/recovery/pricing"
import { NextResponse } from "next/server"

import { processQuote }
from "@/lib/raffles/business/processQuote"

export const runtime = "nodejs"

export async function POST(
  req: Request
) {

  try {

    const body =
      await req.json()

    if (!Number.isSafeInteger(body?.quantity) || body.quantity < 1 || body.quantity > 20 ||
        typeof body.raffle_id !== "string" ||
        (body.commercialCode != null && typeof body.commercialCode !== "string")) {
      return NextResponse.json({ error: "invalid_quote" }, { status: 400 })
    }
    const initial =
      await processQuote({

        raffleId:
          body.raffle_id,

        quantity:
          Number(body.quantity),

        tracking:{

  commercialCode:
    body.commercialCode,

  source:
    body.source,

  referrer:
    body.referrer,

  utm_source:
    body.utm_source,

  utm_medium:
    body.utm_medium,

  utm_campaign:
    body.utm_campaign,

  utm_content:
    body.utm_content,

  utm_term:
    body.utm_term,

  ip:
    body.ip,

  userAgent:
    body.userAgent

}

      })

    const {quote}=await recoveryPrice(req,initial)
    return NextResponse.json({
      ...quote,
      affiliate: quote.affiliate ? { code: quote.affiliate.code } : null
    })
  } catch {
    return NextResponse.json({ error: "quote_unavailable" }, { status: 400 })
  }
}
