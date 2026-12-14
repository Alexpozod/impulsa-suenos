"use client"
import { supabase } from "@/src/lib/supabase"

import {
  useState, useRef,
  useEffect
} from "react"

export default function MyTicketsPage() {

  const [email, setEmail] =
    useState("")

  const edited = useRef(false)
  const [sessionEmail, setSessionEmail] = useState("")
  const [code, setCode] = useState("")
  const [sent, setSent] = useState(false)
  const [message, setMessage] = useState("")
  const [searched, setSearched] = useState(false)

  useEffect(() => {
    let active = true
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (active && user?.email && user.email_confirmed_at) {
        setSessionEmail(user.email.toLowerCase())
        if (!edited.current) setEmail(user.email.toLowerCase())
      }
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const [loading, setLoading] =
    useState(false)

  const [tickets, setTickets] =
    useState<any[]>([])

    const groupedTickets =
  Object.values(

    tickets.reduce(
      (acc: any, ticket: any) => {

        const raffleId =
          ticket.raffle_id

        if (!acc[raffleId]) {

          acc[raffleId] = {

            raffle:
              ticket.raffle,

            tickets: []
          }
        }

        acc[raffleId]
          .tickets
          .push(ticket)

        return acc

      },
      {}
    )

  )

  const normalized = email.trim().toLowerCase()
  const sameUser = Boolean(sessionEmail && sessionEmail === normalized)

  async function searchTickets(resend = false) {
    if (loading || !normalized) return
    setLoading(true)
    setMessage("")
    setTickets([])
    setSearched(false)
    try {
      const verify = sent && !resend
      let res: Response
      if (sameUser && !sent) {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session || session.user.email?.toLowerCase() !== normalized) {
          setSessionEmail("")
          setMessage("Tu sesión cambió. Solicita un código para continuar.")
          return
        }
        res = await fetch("/api/raffles/my-tickets", {
          headers: { Authorization: "Bearer " + session.access_token }, cache: "no-store"
        })
        if ([401, 403].includes(res.status)) {
          setSessionEmail("")
          setMessage("Solicita un código para verificar el correo de compra.")
          return
        }
      } else {
        res = await fetch("/api/raffles/my-tickets", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalized, code: verify ? code : undefined })
        })
      }
      if (res.status === 429) return setMessage("Espera un minuto antes de pedir otro código. Máximo 5 por hora por correo.")
      if (res.status === 400) return setMessage("Revisa el correo y los datos ingresados.")
      if (res.status === 403) return setMessage("Código incorrecto o vencido. Revisa el último correo o solicita otro código.")
      if (!res.ok) throw new Error()
      const data = await res.json()
      setCode("")
      if (data.sent) {
        setSent(true)
        if (resend) setMessage("Te enviamos un nuevo código.")
        return
      }
      if (!Array.isArray(data)) throw new Error()
      setSent(false)
      setTickets(data)
      setSearched(true)
    } catch {
      setMessage("No pudimos completar la consulta. Inténtalo de nuevo en un minuto.")
    } finally {
      setLoading(false)
    }
  }

  return (

    <div
      className="
        min-h-screen
        bg-[#FAF9F5]
        text-[#002314]
      "
    >

      <div
        className="
          max-w-5xl
          mx-auto
          px-4
          py-12
        "
      >

        <div className="mb-8">

  <h1
    className="
      text-4xl
      font-black
      mb-3
    "
  >
    🎟️ Mis Participaciones
  </h1>

  <p
    className="
      text-[#002314]
      max-w-2xl
      leading-relaxed
    "
  >
    Usa el correo de tu compra. Si no coincide con tu sesión, te enviaremos un código para consultar tus tickets sin crear una cuenta.
  </p>
</div>

        <form className="bg-[#EDE8FD] border border-[#002314]/20 rounded-3xl p-6 space-y-4"
          onSubmit={event => { event.preventDefault(); void searchTickets() }}>
          <label htmlFor="buyer-email" className="block font-bold">Correo de compra</label>
          <input id="buyer-email" type="email" required maxLength={254} autoComplete="email"
            placeholder="Ingresa el correo que usaste al comprar"
            value={email} disabled={loading}
            onChange={e => {
              edited.current = true
              setEmail(e.target.value)
              setSent(false)
              setCode("")
              setTickets([])
              setSearched(false)
              setMessage("")
            }}
            className="w-full bg-[#FAF9F5] border border-[#002314]/20 rounded-2xl px-4 py-4"
          />
          {sent && <>
            <label className="block" htmlFor="ticket-code">Ingresa el código de 6 dígitos que enviamos a tu correo. Vence en 5 minutos.</label>
            <input id="ticket-code" required inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]{6}" maxLength={6} placeholder="Código de verificación"
              disabled={loading} value={code} autoFocus
              onChange={e => setCode(e.target.value.replace(/[^0-9]/g, ""))}
              className="w-full bg-[#FAF9F5] border border-[#002314]/20 rounded-2xl px-4 py-4" />
          </>}
          {message && <p role="alert">{message}</p>}
          <button type="submit" disabled={loading}
            className="w-full py-4 rounded-2xl bg-[#7048E8] text-white font-bold disabled:opacity-60">
            {loading ? "Procesando…" : sent || sameUser ? "Buscar mis participaciones" : "Enviar código a mi correo"}
          </button>
          {sent && <button type="button" disabled={loading} onClick={() => void searchTickets(true)}
            className="underline">Reenviar código</button>}
        </form>
        <div
          className="
            mt-8
            space-y-6
          "
        >

{groupedTickets.map(
  (group: any) => (

    <div
      key={
        group.raffle?.id
      }
      className="
        bg-[#EDE8FD]
        border
        border-[#002314]/20
        rounded-3xl
        p-6
      "
    >

      <div
        className="
          flex
          items-center
          gap-4
          mb-6
        "
      >

        <img
          src={
            group.raffle?.cover_image
          }
          alt=""
          className="
            w-20
            h-20
            rounded-xl
            object-cover
          "
        />

        <div>

          <h2
            className="
              font-bold
              text-xl
            "
          >
            {
              group.raffle?.title
            }
          </h2>

          <p
  className="
    text-[#002314]
    mt-1
  "
>
  🎟️ {group.tickets.length}{" "}
  {group.tickets.length === 1
    ? "ticket registrado"
    : "tickets registrados"}
</p>

        </div>

      </div>

      <div
        className="
          flex
          flex-wrap
          gap-2
        "
      >

        {group.tickets.map(
  (ticket: any) => {

        const isWinner =
      ticket.status === "winner"

    const isComplimentary =
      ticket.status ===
      "complimentary"

    return (

      <div
        key={ticket.id}
        className={`
          px-3
          py-2
          rounded-xl
          border
          text-sm

                    ${
            isWinner
              ? "bg-yellow-500/20 border-yellow-500 text-yellow-800 font-bold"
              : isComplimentary
                ? "bg-[#7048E8]/10 border-cyan-500/60 text-[#7048E8]"
                : "bg-[#FAF9F5] border-[#002314]/20"
          }
        `}
      >

                {isWinner && (
          <div
            className="
              text-xs
              mb-1
            "
          >
            🏆 GANADOR
          </div>
        )}

        {isComplimentary && (
          <div
            className="
              text-xs
              mb-1
              font-bold
              text-[#7048E8]
            "
          >
            🎁 PROMOCIONAL
          </div>
        )}

        {ticket.ticket_code}

      </div>

    )

  }
)}

      </div>

    </div>

  )
)}

               </div>

        {searched && !loading && tickets.length === 0 && (

          <div
            className="
              mt-8
              bg-[#EDE8FD]
              border
              border-[#002314]/20
              rounded-3xl
              p-10
              text-center
            "
          >

            <div className="text-6xl mb-4">
              🎟️
            </div>

            <h2
              className="
                text-2xl
                font-black
                mb-3
              "
            >
              No encontramos participaciones
            </h2>

            <p
              className="
                text-[#002314]
                max-w-xl
                mx-auto
                leading-relaxed
              "
            >
              Ingresa el mismo correo electrónico que utilizaste
              al realizar la compra. Si acabas de pagar, espera unos
              instantes mientras procesamos tu participación.
            </p>

          </div>

        )}

      </div>

    </div>
  )
}