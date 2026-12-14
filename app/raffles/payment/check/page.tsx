"use client"

import {
  Suspense,
  useEffect
} from "react"

import {
  useRouter
} from "next/navigation"

function PaymentCheckContent() {

  const router = useRouter()
  
  useEffect(() => {

    const params = new URLSearchParams(window.location.search)
    if (params.get("provider") === "payku") {
      const id = params.get("order")
      if (!id || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
        router.replace("/raffles/my-tickets")
        return
      }
      let stopped = false
      let timer: ReturnType<typeof setTimeout>
      let attempts = 0
      const check = async () => {
        if (stopped) return
        attempts++
        try {
          if (attempts === 1 || attempts === 5) {
            await fetch("/api/raffles/webhook/payku", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ return_order: id })
            })
          }
          const res = await fetch("/api/raffles/order-status?order_id=" + id, { cache: "no-store" })
          const status = await res.json()
          if (stopped) return
          if (res.ok && status.payment_status === "approved" && status.order_status === "paid") {
            router.replace("/raffles/payment/success?order=" + id)
            return
          }
        } catch { /* retry after a temporary network failure */ }
        if (stopped) return
        if (attempts >= 8) {
          router.replace("/raffles/payment/pending?provider=payku&order=" + id)
          return
        }
        timer = setTimeout(check, 2500)
      }
      void check()
      return () => { stopped = true; clearTimeout(timer) }
    }

    async function verify() {

      const orderId =
  localStorage.getItem(
    "last_raffle_order_id"
  )

console.log(
  "CHECK PAGE ORDER",
  orderId
)

console.log(
  "LOCAL STORAGE",
  {
    orderId,
    allKeys: Object.keys(localStorage)
  }
)

      if (!orderId) {

  console.error(
    "NO last_raffle_order_id EN LOCAL STORAGE"
  )

  router.replace(
    "/raffles/payment/failure"
  )

  return

}

      try {

        const res =
          await fetch(
            `/api/raffles/order-status?order_id=${orderId}`
          )

        const json =
          await res.json()

          console.log(
            "CHECK PAGE STATUS",
            json
          )

        console.log(
          "ORDER STATUS",
          json
        )

        if (
          json.payment_status === "approved" &&
          json.order_status === "paid"
        ) {

          router.replace(
            `/raffles/payment/success?order=${orderId}`
          )

          return

        }

        if (
          json.payment_status === "failed" ||
          json.order_status === "cancelled"
        ) {

          router.replace(
            "/raffles/payment/failure"
          )

          return

        }

        router.replace(
          "/raffles/payment/pending"
        )

      } catch {

        router.replace(
          "/raffles/payment/pending"
        )

      }

    }

    verify()

  }, [router])

  return (
    <div className="min-h-screen flex items-center justify-center">
      Verificando pago...
    </div>
  )

}

export default function Page() {

  return (

    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          Verificando...
        </div>
      }
    >

      <PaymentCheckContent />

    </Suspense>

  )

}