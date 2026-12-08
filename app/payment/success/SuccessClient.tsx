'use client'

import { useSearchParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export default function SuccessClient() {

  const searchParams = useSearchParams()
  const router = useRouter()

  const [status, setStatus] = useState('Procesando...')
  const [amount, setAmount] = useState(0)
  const [campaign, setCampaign] = useState<any>(null)
  const [loadingData, setLoadingData] = useState(true)

  useEffect(() => {
    const paymentId = searchParams.get('payment_id')
    const receipt = searchParams.get('receipt')
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false

    setStatus('Verificando confirmación del pago...')
    setAmount(0)
    setCampaign(null)
    setLoadingData(true)

    async function verify(attempt = 0) {
      if (cancelled) return
      try {
        if (paymentId && receipt) {
          const params = new URLSearchParams({ payment_id: paymentId, receipt })
          const res = await fetch('/api/payment-info?' + params, {
            cache: 'no-store', signal: controller.signal
          })
          const data = await res.json()
          if (cancelled) return
          if (res.ok && data.status === 'confirmed' && Number(data.amount) > 0) {
            setAmount(Number(data.amount))
            setCampaign(data.campaign)
            setStatus('✅ Pago confirmado')
            setLoadingData(false)
            return
          }
          if (attempt < 10) {
            timer = setTimeout(() => void verify(attempt + 1), 1500)
            return
          }
        }
      } catch {
        if (cancelled) return
        if (attempt < 10) {
          timer = setTimeout(() => void verify(attempt + 1), 1500)
          return
        }
      }
      if (!cancelled) {
        setStatus('⏳ Confirmación pendiente. Revisa tu correo; no repitas el pago por este mensaje.')
        setLoadingData(false)
      }
    }
    void verify()
    return () => {
      cancelled = true
      controller.abort()
      if (timer) clearTimeout(timer)
    }
  }, [searchParams])

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">

      <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md text-center">

        <h1 className="text-2xl font-bold mb-4">
          Resultado del pago
        </h1>

        <p className="text-lg mb-4">{status}</p>

        {loadingData && (
          <p className="text-gray-500 mb-4">
            Procesando confirmación de pago...
          </p>
        )}

        {!loadingData && amount > 0 && (
          <>
            <div className="mb-4">
              <p className="text-gray-500 text-sm">Monto de la donación</p>
              <p className="text-xl font-bold text-green-600">
                ${amount.toLocaleString()}
              </p>
            </div>

            {campaign && (
              <div className="mb-4">
                <p className="text-gray-500 text-sm">Campaña</p>
                <p className="font-semibold">{campaign.title}</p>
              </div>
            )}
          </>
        )}

        <div className="flex flex-col gap-3">

          <button
            onClick={() => router.push('/campaigns')}
            className="bg-primary text-white py-3 rounded-lg font-semibold"
          >
            Seguir donando
          </button>

          <button
            onClick={() => router.push('/dashboard')}
            className="border py-3 rounded-lg font-semibold"
          >
            Ir al dashboard
          </button>

        </div>

      </div>

    </main>
  )
}