import { ticketLookupEmail } from "@/lib/raffles/emails/ticketLookupEmail"
import { createHmac, randomInt } from "node:crypto"
import { Resend } from "resend"
import { z } from "zod"
import { requireUser } from "@/lib/auth/requireUser"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"

const supabase =
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

export async function GET(
  req: Request
) {

  try {

    const { searchParams } =
      new URL(req.url)

    let user: Awaited<ReturnType<typeof requireUser>>
    try {
      user = await requireUser(req)
    } catch {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json({ error: "email_unverified" }, { status: 403 })
    }

    const verifiedEmail = user.email?.trim().toLowerCase()
    const requestedEmail = searchParams.get("email")?.trim().toLowerCase()

    if (!verifiedEmail) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 })
    }

    if (requestedEmail && requestedEmail !== verifiedEmail) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 })
    }

    return await lookup(verifiedEmail)
  } catch {
    return NextResponse.json({ error: "lookup_unavailable" }, { status: 503 })
  }
}

const privateHeaders = { "Cache-Control": "private, no-store" }

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null)
    const parsed = z.object({
      email: z.string().trim().max(254).email().toLowerCase(),
      code: z.string().regex(/^\d{6}$/).optional()
    }).strict().safeParse(body)
    if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 })
    const { email, code } = parsed.data
    const ip = (req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim()
    const digest = (s: string) => createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
      .update("raffles:ticket-lookup:" + s).digest("hex")
    const pin = code ?? String(randomInt(100000, 1000000))
    const { data, error } = await supabase.schema("raffles").rpc("ticket_lookup_challenge", {
      p_email: digest("email:" + email), p_ip: digest("ip:" + ip),
      p_digest: digest("pin:" + email + ":" + pin), p_send: code === undefined
    })
    if (error) throw error
    if (data !== true) return NextResponse.json({ error: code ? "invalid_code" : "rate_limit" },
      { status: code ? 403 : 429, headers: privateHeaders })
    if (code) return await lookup(email)
    const sent = await new Resend(process.env.RESEND_API_KEY!).emails.send({
      from: "ImpulsaSueños <tickets@impulsasuenos.com>",
      to: email,
      subject: "Código para consultar tus participaciones · ImpulsaSueños",
      html: ticketLookupEmail(pin),
      text: "Tu código para consultar tus participaciones es " + pin +
        ". Vence en 5 minutos y solo se puede usar una vez. No lo compartas. Si no lo solicitaste, ignora este mensaje."
    })
    if (sent.error || !sent.data?.id) throw new Error("delivery_failed")
    return NextResponse.json({ sent: true }, { headers: privateHeaders })
  } catch {
    return NextResponse.json({ error: "lookup_unavailable" }, { status: 503, headers: privateHeaders })
  }
}

async function lookup(email: string) {
    const {
      data,
      error
    } =
      await supabase
        .schema("raffles")
        .from("ticket_inventory")
        .select(`
          id,
          ticket_code,
          status,
          created_at,
          raffle_id
        `)
        .eq("buyer_email", email)
.in(
  "status",
  [
    "paid",
    "winner",
    "complimentary"
  ]
)
        .order(
          "created_at",
          {
            ascending: false
          }
        )

    if (error) throw error
    if (!data?.length) return NextResponse.json([], { headers: privateHeaders })

    const raffleIds =
      [...new Set(
        (data || []).map(
          ticket => ticket.raffle_id
        )
      )]

    const {
      data: raffles, error: raffleError
    } =
      await supabase
        .schema("raffles")
        .from("raffles")
        .select(`
          id,
          title,
          slug,
          cover_image,
          status
        `)
        .in(
          "id",
          raffleIds.length
            ? raffleIds
            : ["00000000-0000-0000-0000-000000000000"]
        )

    if (raffleError) throw raffleError
    const raffleMap =
      new Map(
        (raffles || []).map(
          raffle => [
            raffle.id,
            raffle
          ]
        )
      )

    const result =
      (data || []).map(
        ticket => ({

          ...ticket,

          raffle:
            raffleMap.get(
              ticket.raffle_id
            ) || null

        })
      )

    return NextResponse.json(result, { headers: privateHeaders })
}
