import {participation} from "./brand"
import { Resend }
from "resend"

const resend =
  new Resend(
    process.env.RESEND_API_KEY
  )

export async function sendTicketsEmail({

  idempotencyKey,
  email,
  raffleTitle,
  tickets,
  digitalResources = []

}: {

  idempotencyKey?: string
  email: string

  raffleTitle: string

  tickets: any[]

  digitalResources?: {

    title: string

    description: string

    downloadUrl: string

    expiresInDays: number

  }[]

}) {

  const result = await resend.emails.send({

    from:
      "ImpulsaSueños <tickets@impulsasuenos.com>",

    to: email,

    subject:
  `🎟️ Confirmación de participación - ${raffleTitle}`,

    ...participation(raffleTitle,tickets,digitalResources)
  }, idempotencyKey ? { idempotencyKey } : undefined)
  if (idempotencyKey && (result.error || !result.data?.id)) throw new Error("payku_ticket_email_failed")
}
