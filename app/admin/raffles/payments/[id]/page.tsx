"use client"

import { paymentProviderLabel } from "@/lib/raffles/admin/paymentLabels"

import {
  useEffect,
  useState
} from "react"

import {
  useParams
} from "next/navigation"

import { supabase }
from "@/src/lib/supabase"

export default function PaymentDetailPage() {

  const params =
    useParams()

  const [loading, setLoading] =
    useState(true)

  const [payment, setPayment] =
    useState<any>(null)

  const [checking, setChecking] = useState(false)
  const [notice, setNotice] = useState("")

  async function reconcile() {
    if (checking || !window.confirm("Si Payku confirma el pago, se completará la compra y podrán enviarse correos pendientes. ¿Continuar?")) return
    setChecking(true)
    setNotice("")
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const response = await fetch("/api/admin/raffles/reconcile-payment", {
        method: "POST",
        headers: { Authorization: "Bearer " + session?.access_token, "Content-Type": "application/json" },
        body: JSON.stringify({payment_id:payment.id})
      })
      if (response.ok && (await response.json()).processed) {
        setNotice("Pago confirmado y compra procesada.")
        await load()
      } else {
        setNotice("No se pudo confirmar la compra. Revisa el estado en Payku antes de solicitar otro pago.")
      }
    } catch {
      setNotice("No se pudo consultar el estado. Actualiza la página antes de reintentar.")
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {

    load()

  }, [])

  async function load() {

    try {

      const {
        data: { session }
      } =
        await supabase.auth
          .getSession()

      const res =
  await fetch(
    `/api/admin/raffles/payments/${params.id}`,
          {
            headers: {
              Authorization:
                `Bearer ${session?.access_token}`
            }
          }
        )

      const json =
        await res.json()

      setPayment(
        json.payment
      )

    } catch (error) {

      console.error(error)

    } finally {

      setLoading(false)
    }
  }

  if (loading) {

    return (
      <div className="p-6">
        Cargando...
      </div>
    )
  }

  if (!payment) {

  return (
    <div className="p-6">
      Pago no encontrado
    </div>
  )
}

  const netAmount =
    Number(
      payment.amount_clp || 0
    ) -
    Number(
      payment.provider_fee || 0
    )

  return (

    <div className="space-y-6">

      {payment.provider === "payku" && !payment.processed_at &&
        ["pending","processing","approved"].includes(payment.status) && (
          <button type="button" className="rounded-lg border px-4 py-2 font-medium disabled:opacity-50"
            disabled={checking} onClick={reconcile}>
            {checking ? "Consultando…" : "Verificar y completar con Payku"}
          </button>
        )}
      {notice && <p role="status">{notice}</p>}

      <div>

        <h1
          className="
            text-3xl
            font-bold
          "
        >
          💳 Detalle del pago
        </h1>

        <p className="text-[#002314] mt-2">
          Auditoría y trazabilidad
        </p>

      </div>

      {/* FINANCIERO */}

      <div
        className="
          grid
          md:grid-cols-3
          gap-4
        "
      >

        <Card
          title="Monto"
          value={`$${Number(
            payment.amount_clp
          ).toLocaleString()}`}
        />

        <Card
          title="Comisión"
          value={`$${Number(
            payment.provider_fee
          ).toLocaleString()}`}
        />

        <Card
          title="Neto"
          value={`$${netAmount.toLocaleString()}`}
        />

      </div>

      {/* PAGO */}

      <Section title="Información del pago">

        <Info
          label="ID del pago"
          value={payment.id}
        />

        <Info
          label="Pasarela"
          value={paymentProviderLabel(payment.provider)}
        />

        <Info
          label="ID en la pasarela"
          value={
            payment.provider_payment_id
          }
        />

        <Info
          label="Estado"
          value={payment.status}
        />

        <Info
          label="Creado"
          value={
            new Date(
              payment.created_at
            ).toLocaleString()
          }
        />

      </Section>

      {/* COMPRADOR */}

      <Section title="Comprador">

        <Info
          label="Nombre"
          value={
            payment.orders?.buyer_name
          }
        />

        <Info
          label="Email"
          value={
            payment.orders?.buyer_email
          }
        />

        <Info
  label="Teléfono"
  value={
    payment.orders?.buyer_phone
  }
/>

        <Info
  label="IP"
  value={
    payment.orders?.ip_address
  }
/>

<Info
  label="User Agent"
  value={
    payment.orders?.user_agent
  }
/>

      </Section>

      {/* ORDEN */}

      <Section title="Orden">

        <Info
          label="ID de la orden"
          value={
            payment.order_id
          }
        />

        <Info
          label="Cantidad"
          value={
            payment.orders?.quantity
          }
        />

        <Info
  label="Tickets Entregados"
  value={
    payment.tickets?.length || 0
  }
/>

        <Info
          label="Estado"
          value={
            payment.orders?.status
          }
        />

        <Info
          label="Email enviado"
          value={
            payment.orders
              ?.confirmation_email_sent
              ? "Sí"
              : "No"
          }
        />

        <Info
  label="Fecha Email"
  value={
    payment.orders
      ?.confirmation_email_sent_at
  }
/>

      </Section>

      {/* SORTEO */}

      <Section title="Sorteo">

        <Info
          label="Título"
          value={
            payment.raffles?.title
          }
        />

        <Info
          label="Slug"
          value={
            payment.raffles?.slug
          }
        />

      </Section>

{/* TICKETS */}

<Section title="Tickets Asociados">

  {payment.tickets?.length ? (

    <div
  className="
    grid
    md:grid-cols-2
    xl:grid-cols-3
    gap-3
  "
>

      {payment.tickets.map(
        (ticket: any) => (

          <div
            key={ticket.id}
            className="
              flex
              justify-between
              items-center
              rounded-xl
              border
              border-[#002314]/20
              bg-[#FAF9F5]
              p-3
            "
          >

            <div>

              <p className="font-medium">

                {ticket.ticket_code}

              </p>

              <p className="text-sm text-[#002314]">

                Número:
                {" "}
                {ticket.ticket_number}

              </p>

            </div>

            <div>

              <span
                className="
                  px-2
                  py-1
                  rounded-full
                  text-xs
                  bg-green-100/40
                  text-green-800
                "
              >
                {ticket.status}
              </span>

            </div>

          </div>

        )
      )}

    </div>

  ) : (

    <p className="text-[#002314]">
      Sin tickets asociados
    </p>

  )}

</Section>

      {/* AUDITORIA */}

      <Section title="Auditoría">

        <Info
          label="Metadata"
          value={
            payment.metadata
              ? "Disponible"
              : "Vacía"
          }
        />

        <Info
          label="Webhook"
          value={
            payment.webhook_payload
              ? "Recibido"
              : "No registrado"
          }
        />

      </Section>

    </div>
  )
}

function Card({
  title,
  value
}: any) {

  return (

    <div
      className="
        bg-[#EDE8FD]
        border
        border-[#002314]/20
        rounded-3xl
        p-5
      "
    >

      <p className="text-[#002314]">
        {title}
      </p>

      <h3
        className="
          text-3xl
          font-bold
          mt-2
        "
      >
        {value}
      </h3>

    </div>
  )
}

function Section({
  title,
  children
}: any) {

  return (

    <div
      className="
        bg-[#EDE8FD]
        border
        border-[#002314]/20
        rounded-3xl
        p-6
      "
    >

      <h2
        className="
          text-xl
          font-bold
          mb-5
        "
      >
        {title}
      </h2>

      <div className="space-y-3">
        {children}
      </div>

    </div>
  )
}

function Info({
  label,
  value
}: any) {

  return (

    <div
      className="
        flex
        justify-between
        gap-4
      "
    >

      <span className="text-[#002314]">
        {label}
      </span>

      <span className="font-medium break-all">
        {String(value ?? "-")}
      </span>

    </div>
  )
}