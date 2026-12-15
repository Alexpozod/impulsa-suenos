import {participation} from "./brand"
import { Resend }
from "resend"

const resend =
  new Resend(
    process.env.RESEND_API_KEY
  )

interface SendComplimentaryTicketsEmailParams {

  email: string

  buyerName: string

  raffleTitle: string

  tickets: {
    ticket_code: string
  }[]

  campaignName?: string | null

  reason?: string | null

}

export async function
sendComplimentaryTicketsEmail({

  email,

  buyerName,

  raffleTitle,

  tickets,

  campaignName,

  reason

}: SendComplimentaryTicketsEmailParams) {

  const {
    data,
    error
  } =
    await resend.emails.send({

      from:
        "ImpulsaSueños <tickets@impulsasuenos.com>",

      to:
        email,

      subject:
        `🎁 Tus participaciones fueron asignadas - ${raffleTitle}`,

      ...participation(raffleTitle,tickets,[],{buyerName,campaignName,reason})
    })

  if (error) {

    console.error(
      "send complimentary tickets email error",
      error
    )

    throw new Error(
      "complimentary_email_failed"
    )
  }

  return data
}