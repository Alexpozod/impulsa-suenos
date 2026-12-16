"use client"

import { legalDocument } from "@/lib/raffles/publicSummary"
import PendingCheckout, {type PendingInfo} from "@/app/components/raffles/public/PendingCheckout"
import CartReminder from "@/app/components/raffles/public/CartReminder"
import {checkoutAttribution} from "@/lib/raffles/analytics/attribution"
import {
  useEffect, useRef,
  useState
} from "react"

import {

useParams,
useSearchParams

}

from "next/navigation"

type RaffleData = {
  id: string
  slug: string
  title: string
  prize_title: string
  cover_image: string
  legal_document_url?: string | null
  ticket_price_clp: number
}

export default function CheckoutPage() {

  const params = useParams()

  const searchParams =
useSearchParams()

  const paykuPilot = searchParams.get("pilot") === "payku"

  const [raffle, setRaffle] =
    useState<RaffleData | null>(null)

  const [loading, setLoading] =
    useState(true)

  const [quantity, setQuantity] =
    useState(1)

  const [buyerName, setBuyerName] =
    useState("")

  const [buyerEmail, setBuyerEmail] =
    useState("")

    const [buyerPhone, setBuyerPhone] =
    useState("")

  const [
    studentDebtAmount,
    setStudentDebtAmount
  ] =
    useState("")

    const [buyerRut, setBuyerRut] =
useState("")

const [pending,setPending]=useState<PendingInfo|null>(null)
useEffect(()=>{setPending(null)},[buyerEmail,raffle?.id])
const [resume,setResume]=useState("")
const recoveryHeaders:Record<string,string>=resume&&!paykuPilot?{"x-raffles-recovery":resume}:{}
const [commercialCode, setCommercialCode] =
useState("")

    const [processing, setProcessing] =
  useState(false)

    const [acceptTerms, setAcceptTerms] =
  useState(false)

const [marketingConsent, setMarketingConsent] =
  useState(false)

  const [quote, setQuote] =
  useState<any>(null)

const quoteSequence = useRef(0)
const optionsSequence = useRef(0)
const [loadingQuote, setLoadingQuote] =
  useState(false)

  const [packQuotes, setPackQuotes] =
useState<any[] | null>(null)

useEffect(() => {

  if (!raffle?.id) {

    return

  }

loadQuote()

loadPackQuotes()

}, [

  raffle?.id,

  quantity,

  commercialCode,resume

])

async function loadQuote() {
  const seq = ++quoteSequence.current

  if (!raffle?.id) {

    return

  }

  try {

  setLoadingQuote(true)
  setQuote(null)

  const res =
  await fetch(

    "/api/raffles/quote",

    {

      method: "POST",

      headers: {
        ...recoveryHeaders,
        "Content-Type":
          "application/json"

      },

      body: JSON.stringify({

        raffle_id:
          raffle.id,

        quantity,

        commercialCode

      })

    }

  )

    if (seq !== quoteSequence.current) return
    if (!res.ok) {

      setQuote(null)

      return

    }

    const json =
      await res.json()

    if (seq === quoteSequence.current) setQuote(json)

  }

  catch (error) {

    if (seq === quoteSequence.current) setQuote(null)

  }

  finally {

    if (seq === quoteSequence.current) setLoadingQuote(false)

  }

}

async function loadPackQuotes() {

  if (!raffle?.id) {

    return

  }

  const request = ++optionsSequence.current
  setPackQuotes(null)
  try {

    const res =
      await fetch(

        "/api/raffles/quote/options",

        {

          method:"POST",

          headers:{
            ...recoveryHeaders,
            "Content-Type":"application/json"

          },

          body:JSON.stringify({

            raffle_id:
              raffle.id,

            commercialCode

          })

        }

      )

    if (!res.ok) {

      if (request === optionsSequence.current) setPackQuotes([])

      return

    }

    const json =
      await res.json()


    if (request === optionsSequence.current) setPackQuotes(
      json.packs ?? []
    )

  }

  catch(error){

    console.error(error)

    if (request === optionsSequence.current) setPackQuotes([])

  }

}
  
  useEffect(() => {

      loadRaffle()
      try{
        const saved=JSON.parse(sessionStorage.getItem("is.resume")||"null")
        if(saved && saved.path===location.pathname && saved.until>Date.now()){
          if(saved.token)setResume(saved.token)
          sessionStorage.removeItem("is.resume")
        }
      }catch{}

const qty =
Number(
searchParams.get(
"qty"
)
)

if (

  qty &&
  [1, 3, 5].includes(qty)

) {

setQuantity(qty)

}

  // Remove data persisted by the previous checkout, including abandoned forms.
  try {
    for (const key of ["raffle_buyer_name", "raffle_buyer_email", "raffle_buyer_phone",
      "raffle_buyer_rut", "raffle_student_debt_amount"]) localStorage.removeItem(key)
    if (!qty) {
      const saved = Number(localStorage.getItem("raffle_quantity"))
      if ([1, 3, 5].includes(saved)) setQuantity(saved)
    }
  } catch { /* Storage may be unavailable in private browsing. */ }
}, [searchParams])

useEffect(() => {
  try { localStorage.setItem("raffle_quantity", String(quantity)) } catch {}
}, [quantity])

  async function loadRaffle() {

    try {

      const res =
        await fetch(
          `/api/raffles/${params.slug}`
        )

      const json =
        await res.json()

      setRaffle(
        json?.raffle || null
      )

    } catch (error) {

      console.error(error)

    } finally {

      setLoading(false)

    }

  }

const formReady=Boolean(buyerName.trim() && buyerEmail.trim() && buyerPhone.trim() && buyerRut.trim() && Number.isInteger(Number(studentDebtAmount)) && Number(studentDebtAmount)>0 && Number(studentDebtAmount)<=999999999999 && acceptTerms)
useEffect(()=>{if(formReady)window.dispatchEvent(new Event("is-form"))},[formReady])
async function buyTickets() {

  if (processing || loadingQuote || !quote || quote.requestedQuantity !== quantity) return

  if (!raffle?.id) {
    return
  }

  if (!buyerName.trim()) {

    alert("Ingresa tu nombre")

    return
  }

  if (!buyerEmail.trim()) {

    alert("Ingresa tu correo")

    return
  }

    if(!buyerRut.trim()){

    alert(
    "Ingresa tu RUT"
    )

    return

    }

    if (!buyerPhone.trim()) {

    alert(
      "Ingresa tu teléfono"
    )

    return
  }

  const normalizedStudentDebtAmount =
    Number(
      studentDebtAmount
    )

  if (
    !Number.isInteger(
      normalizedStudentDebtAmount
    ) ||
    normalizedStudentDebtAmount <= 0
  ) {

    alert(
      "Ingresa el monto aproximado de tu deuda estudiantil"
    )

    return

  }

  if (
    normalizedStudentDebtAmount >
    999999999999
  ) {

    alert(
      "El monto de deuda ingresado no es válido"
    )

    return

  }

  if (!acceptTerms) {

  alert(
"Debes aceptar las Bases Legales y los Términos y Condiciones para continuar."
)

  return
}

try {

  setProcessing(true)
  
  const headers = new Headers({ ...recoveryHeaders,"Content-Type": "application/json" })
  if (paykuPilot) {
    const { supabase } = await import("@/src/lib/supabase")
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) {
      alert("Inicia sesión como administrador de Sorteos para probar Payku.")
      return
    }
    headers.set("Authorization", "Bearer " + session.access_token)
    headers.set("x-raffles-pilot", "payku")
  }

  const res = await fetch("/api/raffles/create-payment", {
        method: "POST",
        headers,
        body: JSON.stringify({

  raffle_id:
    raffle.id,

  quantity,

  expectedTotal: quote.total,
  expectedTickets: quote.finalQuantity,
  buyer_name:
    buyerName,

  buyer_email:
    buyerEmail,

  buyer_rut:
    buyerRut,

    buyer_phone:
    buyerPhone,

  student_debt_amount_clp:
    normalizedStudentDebtAmount,

  ...(paykuPilot ? {source:"web"} : checkoutAttribution()),

commercialCode

})
      }
    )

  const json =
  await res.json()

  if (json?.error==="recovery_email"){
    alert("Para usar el descuento de recuperación, ingresa el correo que recibió el recordatorio.")
    return
  }
  if (json?.error === "coupon_unavailable" || json?.error === "quote_changed") {
    alert("El código no está disponible para esta compra o el total cambió. Revisa el resumen antes de continuar.")
    await loadQuote()
    return
  }
  if (paykuPilot && json?.error === "pilot_amount_limit") {
    alert("La prueba de Payku permite una participación de hasta $1.500. Verifica el cupón.")
    return
  }
  if (paykuPilot && res.status === 401) {
    alert("Tu sesión expiró. Vuelve a iniciar sesión y abre el enlace de prueba de Payku.")
    return
  }
  if (paykuPilot && json?.pilotFailure) {
    alert("No se pudo iniciar el pago con Payku. Código de diagnóstico: " + json.pilotFailure)
    return
  }
  if (paykuPilot && res.status === 403) {
    alert("La prueba de Payku requiere acceso de administrador y el piloto activo.")
    return
  }

  if (json?.order_id) {
    try { localStorage.setItem("last_raffle_order_id", json.order_id) } catch {}
  }

if (res.ok && json.redirect_url) {
  window.dispatchEvent(new Event("is-pay"))
  window.location.assign(json.redirect_url)
  return
}

if (!res.ok) {

  if (
    json?.error ===
    "pending_order_exists"
  ) {

    setPending({...json,until:Date.now()+(json.seconds||900)*1000})

    return
  }

  if (
    json?.error ===
    "rate_limit"
  ) {

    alert(
      "Demasiadas solicitudes. Intenta nuevamente en unos minutos."
    )

    return
  }

  alert(
    "No fue posible iniciar el pago."
  )

  return
}

} catch (error) {

  console.error(error)

} finally {

  setProcessing(false)

}

}

  if (loading) {

    return (
      <div className="min-h-screen bg-[#FAF9F5] text-[#002314] flex items-center justify-center">
        Cargando checkout...
      </div>
    )

  }

  if (!raffle) {

    return (
      <div className="min-h-screen bg-[#FAF9F5] text-[#002314] flex items-center justify-center">
        Sorteo no encontrado
      </div>
    )

  }

  return (

    <div className="min-h-screen bg-[#FAF9F5] text-[#002314] py-12 px-4">

      <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-8">

        <div>

          <img
            src={raffle.cover_image}
            alt={raffle.title}
            className="
              w-full
              rounded-3xl
              border
              border-[#002314]/20
            "
          />

        </div>

        <div
  className="
    bg-[#EDE8FD]
    border
    border-[#002314]/20
    rounded-3xl
    p-6
    max-w-xl
  "
>

          <p className="text-[#7048E8] font-semibold mb-2">
            Checkout Seguro
          </p>

          <h1 data-journey="Cantidad" className="text-3xl lg:text-4xl font-black mb-4">
            {raffle.prize_title}
          </h1>

          <p className="text-[#002314] mb-6">
  Participación oficial del sorteo
</p>

<div
  className="
    grid
    grid-cols-1
    sm:grid-cols-3
    gap-2
    mb-6
  "
>

  <div
    className="
      bg-[#FAF9F5]
      border
      border-[#002314]/20
      rounded-xl
      py-2
      px-2
      text-center
      text-[13px]
      leading-5
      text-[#002314]
    "
  >
    {paykuPilot ? "Prueba de administrador · Cobro real con Payku" : "🔒 Pago seguro con Payku"}

  </div>

  <div
    className="
      bg-[#FAF9F5]
      border
      border-[#002314]/20
      rounded-xl
      py-2
      px-2
      text-center
      text-[13px]
      leading-5
      text-[#002314]
    "
  >
    🎟️ Participaciones asignadas automáticamente
  </div>

  <div
    className="
      bg-[#FAF9F5]
      border
      border-[#002314]/20
      rounded-xl
      py-2
      px-2
      text-center
      text-[13px]
      leading-5
      text-[#002314]
    "
  >
    🏆 Sorteo verificable
  </div>

</div>
          
            <div
  className="
    grid
    grid-cols-1
    sm:grid-cols-3
    gap-2
  "
>

              {[1, 3, 5].map((value) => {

                const active =
                  quantity === value

                return (

                  <button
                    key={value}
                    type="button"
                    onClick={() => {window.dispatchEvent(new Event("is-pack"));setQuantity(value)}
                    }
                   className={`
                      py-3
                      px-2
                      rounded-xl
                      border
                      font-bold

                      ${
                        active
? "bg-[#7048E8] text-white border-[#7048E8] text-white"
                          : "bg-[#EDE8FD] border-[#002314]/20 text-[#002314]"
                      }
                    `}
                  >

                    <>

                  {(() => {

                  const pack =

                  packQuotes?.find(

                  (p:any)=>

                  p.requestedQuantity === value

                  )

                  const subtotal =
                  Number(
                  pack?.subtotal ??
                  Number(
                  raffle.ticket_price_clp
                  ) * value
                  )

                  const discount =
                  Number(
                  pack?.discount ?? 0
                  )

                  const total =
                  Number(
                  pack?.total ?? subtotal
                  )

                  return (

                  <>

                  <div className="text-sm font-bold">

                  {value === 1

                  ? "Básico"

                  : value === 3

                  ? "Popular ⭐"

                  : "Recomendado 🔥"}

                  </div>

                  <div
                  className={`
                  text-xs
                  mt-0.5
                  ${
                  active ? "text-white" : "text-[#002314]"
                  }
                  `}
                  >

                  {value} {value === 1 ? "participación" : "participaciones"}

                  </div>

                  {

                  discount > 0 && (

                  <div
                  className={`
                  text-[11px]
                  line-through
                  mt-1
                  ${
                  active ? "text-white" : "text-[#002314]"
                  }
                  `}
                  >

                  $

                  {subtotal.toLocaleString("es-CL")}

                  </div>

                  )

                  }

                  {

                  discount > 0 && (

                  <div
                  className={`
                  text-[11px]
                  font-semibold
                  ${
                  active ? "text-white" : "text-emerald-800"
                  }
                  `}
                  >

                  💰 Ahorras $

                  {discount.toLocaleString("es-CL")}

                  </div>

                  )

                  }

                  <div
                  className="
                  text-lg
                  font-black
                  mt-0.5
                  "
                  >

                  {pack?.total != null
  ? "$" + total.toLocaleString("es-CL")
  : <span className="text-sm">{packQuotes === null ? "Calculando…" : "Precio no disponible"}</span>}

                  </div>

                  </>

                  )

                  })()}

                  </>

                  </button>

                )

              })}

                        </div>

          <div
            className="
              mt-8
              bg-[#FAF9F5]
              border
              border-[#002314]/20
              rounded-2xl
              p-4
              space-y-3
            "
          >

            <h3 data-journey="Datos" className="text-lg font-bold">
              Datos del Participante
            </h3>

            <input
              type="text"
              autoComplete="name"
              aria-label="Nombre completo" placeholder="Nombre completo"
              value={buyerName}
              onChange={(e) =>
                setBuyerName(
                  e.target.value
                )
              }
              className="
                w-full
                bg-[#EDE8FD]
                border
                border-[#002314]/20
                rounded-2xl
                px-4
                py-3
              "
            />

            <input
                type="email"
                autoComplete="email"
                aria-label="Correo electrónico" placeholder="Correo electrónico"
              value={buyerEmail}
              onChange={(e) =>
                setBuyerEmail(
                  e.target.value
                )
              }
              className="
                w-full
                bg-[#EDE8FD]
                border
                border-[#002314]/20
                rounded-2xl
                px-4
                py-3
              "
            />

                <input
type="text"
autoComplete="off"
aria-label="RUT" placeholder="RUT"
                value={buyerRut}
                onChange={(e)=>
                setBuyerRut(
                e.target.value
                )
                }
                className="
                w-full
                bg-[#EDE8FD]
                border
                border-[#002314]/20
                rounded-2xl
                px-4
                py-3
                "
                />

                       <input
type="tel"
autoComplete="tel"
aria-label="Teléfono móvil" placeholder="Teléfono móvil"
              value={buyerPhone}
              onChange={(e) =>
                setBuyerPhone(
                  e.target.value
                )
              }
              className="
                w-full
                bg-[#EDE8FD]
                border
                border-[#002314]/20
                rounded-2xl
                px-4
                py-3
              "
            />

            <div
              className="
                w-full
                bg-[#EDE8FD]
                border
                border-[#002314]/20
                rounded-2xl
                px-4
                py-3
              "
            >

              <label
                htmlFor="student-debt-amount"
                className="
                  block
                  text-sm
                  font-semibold
                  text-[#002314]
                  mb-1
                "
              >
                Monto aproximado de tu deuda estudiantil
              </label>

              <p
                className="
                  text-xs
                  text-[#002314]
                  mb-3
                "
              >
                Este monto será verificado únicamente si
                resultas ganador.
              </p>

              <div
                className="
                  flex
                  items-center
                  gap-2
                "
              >

                <span
                  className="
                    text-lg
                    font-bold
                    text-[#002314]
                  "
                >
                  $
                </span>

                <input
                  id="student-debt-amount"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="Ejemplo: 3.500.000"
                  value={
                    studentDebtAmount
                      ? Number(
                          studentDebtAmount
                        ).toLocaleString(
                          "es-CL"
                        )
                      : ""
                  }
                  onChange={(e) => {

                    const digits =
                      e.target.value
                        .replace(
                          /\D/g,
                          ""
                        )
                        .slice(
                          0,
                          12
                        )

                    setStudentDebtAmount(
                      digits
                    )

                  }}
                  className="
                    w-full
                    bg-transparent
                    outline-none
                    text-[#002314]
                    text-lg
                    font-semibold
                  "
                />

              </div>

              <p
                className="
                  text-xs
                  text-amber-800
                  mt-3
                  leading-relaxed
                "
              >
                ImpulsaSueños pagará hasta un máximo de
                <strong>
                  {" "}$5.000.000 CLP{" "}
                </strong>
                por ganador, aunque la deuda declarada sea
                superior.
              </p>

            </div>

            <div
className="
w-full
bg-[#EDE8FD]
border
border-[#002314]/20
rounded-2xl
px-4
py-3
"
>

<div data-journey="Cupón" className="text-xs text-[#002314] mb-2">
Código promocional (opcional)
</div>

<input
type="text"
aria-label="Ingresa tu código promocional" placeholder="Ingresa tu código promocional"
value={commercialCode}
onChange={(e)=>{

const value =
e.target.value
.trim()
.toUpperCase()

setCommercialCode(value)



}}
className="
w-full
bg-transparent
outline-none
text-[#002314]
"
/>

</div>

            <div
  className="
    pt-4
    border-t
    border-[#002314]/20
    space-y-3
  "
>

<div
className="
bg-[#FAF9F5]
border
border-[#002314]/20
rounded-2xl
p-4
mb-4
text-left
"
>

<div data-journey="Resumen" className="text-[#002314] text-sm">
Resumen de compra
</div>

<div className="flex justify-between mt-4">

<span>
🎟️ Solicitados
</span>

<span>

{quote?.requestedQuantity ?? quantity}

</span>

</div>

<div className="flex justify-between mt-2">

<span>
🎁 Bonus
</span>

<span>

+

{quote?.bonusQuantity ?? 0}

</span>

</div>

<div className="flex justify-between mt-2">

<span>
✅ Total participaciones
</span>

<span>

{quote?.finalQuantity ?? quantity}

</span>

</div>

{
quote?.promotion?.name && (

<div
className="
mt-3
rounded-xl
bg-emerald-500/10
border
border-emerald-500/30
p-3
"
>

<div className="text-emerald-800 text-sm font-semibold">
🎉 Promoción aplicada
</div>

<div className="mt-1 text-[#002314]">
{quote.promotion.name}
</div>

</div>

)
}

{
quote?.affiliate?.code && (

<div
className="
mt-3
rounded-xl
bg-[#7048E8]/10
border
border-cyan-500/30
p-3
"
>

<div className="text-[#7048E8] text-sm font-semibold">
⭐ Código aplicado
</div>

<div className="mt-1 text-[#002314]">

{quote.affiliate.code}

</div>

</div>

)
}

{quote?.metadata?.recoverySavings>0 && <div className="mt-3 rounded-xl bg-[#EDE8FD] p-3 text-sm text-[#002314]">
 <b>10 % por retomar tu pack · −${Number(quote.metadata.recoverySavings).toLocaleString("es-CL")}</b>
 <p>Incluido en el descuento total. Usa el correo que recibió el recordatorio.</p>
 <button type="button" className="underline" onClick={()=>setResume("")}>Continuar sin este beneficio</button>
</div>}
{
quote?.discount > 0 && (

<div className="flex justify-between mt-2 text-green-800">

<span>
💰 Descuento
</span>

<span>

-$

{Number(
quote.discount
).toLocaleString("es-CL")}

</span>

</div>

)

}

{

quote?.coupon?.code && (

<div className="flex justify-between mt-2 text-[#7048E8]">

<span>
🏷 Cupón
</span>

<span>

{quote.coupon.code}

</span>

</div>

)

}

<div className="border-t border-[#002314]/20 mt-4 pt-4 flex justify-between font-black text-2xl">

<span>

Total

</span>

<span aria-live="polite" className="text-[#7048E8]">
  {quote?.requestedQuantity === quantity && quote.total != null
    ? "$" + Number(quote.total).toLocaleString("es-CL")
    : loadingQuote || !quoteSequence.current
      ? <span className="text-base">Calculando…</span>
      : <button type="button" onClick={() => { loadQuote(); loadPackQuotes() }}
          className="text-base underline">Reintentar cálculo</button>}
</span>

</div>

</div>

  <div className="flex gap-3 items-start text-sm text-[#002314]">
    <input id="accept-raffle-terms" type="checkbox" className="mt-1 size-4 shrink-0"
      aria-labelledby="raffle-terms-text" checked={acceptTerms}
      onChange={e => setAcceptTerms(e.target.checked)} />
    <span id="raffle-terms-text">
      <label htmlFor="accept-raffle-terms">He leído y acepto las </label>
      <a className="font-semibold underline underline-offset-2" target="_blank" rel="noopener noreferrer"
        href={legalDocument(raffle.legal_document_url) ?? "/raffles/bases"}>
        {legalDocument(raffle.legal_document_url) ? "Bases Legales" : "Bases Generales"}
      </a>{" y los "}
      <a className="font-semibold underline underline-offset-2" target="_blank" rel="noopener noreferrer"
        href="/raffles/terminos">Términos y Condiciones</a> del sorteo.
    </span>
  </div>

  {!paykuPilot && raffle?.id && <CartReminder raffle={raffle.id} email={buyerEmail.trim().toLowerCase()} qty={quantity}/>}
    <label data-journey="Pago"
    className="
      flex
      gap-3
      items-start
      text-sm
      text-[#002314]
    "
  >

    <input
      type="checkbox"
      checked={marketingConsent}
      onChange={(e) =>
        setMarketingConsent(
          e.target.checked
        )
      }
    />

    <span>
      Deseo recibir novedades
      y futuros sorteos.
    </span>

  </label>

{pending?<PendingCheckout info={pending} raffle={raffle.id} email={buyerEmail} expired={()=>setPending(null)}/>:<button
  type="button"
  onClick={buyTickets}
  disabled={

processing || loadingQuote || !quote || quote.requestedQuantity !== quantity ||

!buyerName.trim() ||

!buyerEmail.trim() ||

!buyerRut.trim() ||

!buyerPhone.trim() ||

!acceptTerms

}
  className="
  w-full
  mt-4
  py-4
  rounded-2xl
  bg-[#7048E8] text-white
hover:bg-[#002314]
text-white
  transition
  font-black
  text-lg
  disabled:opacity-60
  disabled:cursor-not-allowed
  disabled:bg-[#EDE8FD]
  disabled:text-[#002314]
"
>

  {
  processing
    ? "Conectando con la pasarela..."
    : "Continuar a Payku"
}

</button>}

</div>

          </div>

        </div>

      </div>

    </div>

  )

}
