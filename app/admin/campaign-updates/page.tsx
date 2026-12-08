'use client'

import { crowdfundingAdminFetch } from "@/lib/auth/crowdfundingAdminFetch"

import { useEffect, useState } from 'react'

export default function AdminCampaignUpdatesPage() {

  const [updates, setUpdates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const load = async () => {
    try {
      const res = await crowdfundingAdminFetch('/api/admin/campaign-updates')
      const data = await res.json()
      if (!Array.isArray(data)) throw new Error("Respuesta inválida")
      setUpdates(data)
      setError("")
    } catch (err) {
      console.error(err)
      setUpdates([])
      setError("No se pudieron consultar las actualizaciones")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const approve = async (id: string) => {
    try {
      await crowdfundingAdminFetch('/api/admin/campaign-updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'approve' })
      })
      await load()
    } catch {
      setError("No se pudo completar la operación")
    }
  }

  const reject = async (id: string) => {
    try {
      await crowdfundingAdminFetch('/api/admin/campaign-updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'reject' })
      })
      await load()
    } catch {
      setError("No se pudo completar la operación")
    }
  }

  if (loading) {
    return <div className="p-6 text-white">Cargando...</div>
  }

  return (
    <main className="p-6 bg-slate-950 text-white min-h-screen">

      <h1 className="text-2xl font-bold mb-6">
        🛡️ Cambios pendientes de campañas
      </h1>

      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!error && updates.length === 0 && (
        <p className="text-gray-400">
          No hay cambios pendientes
        </p>
      )}

      {updates.map((u) => (
        <div key={u.id} className="bg-slate-900 p-4 rounded-xl mb-4">

          <p className="text-xs text-gray-400">
            Campaign ID: {u.campaign_id}
          </p>

          <h2 className="font-bold text-lg mt-1">
            {u.title || 'Sin título'}
          </h2>

          <p className="text-sm text-gray-400 mt-2 line-clamp-3">
            {u.description}
          </p>

          {/* IMÁGENES */}
          {u.images?.length > 0 && (
            <div className="flex gap-2 mt-3 overflow-x-auto">
              {u.images.map((img: string, i: number) => (
                <img
                  key={i}
                  src={img}
                  className="h-16 w-16 object-cover rounded"
                />
              ))}
            </div>
          )}

          <div className="flex gap-2 mt-4">

            <button
              onClick={() => approve(u.id)}
              className="bg-primary px-4 py-1 rounded"
            >
              Aprobar
            </button>

            <button
              onClick={() => reject(u.id)}
              className="bg-red-600 px-4 py-1 rounded"
            >
              Rechazar
            </button>

          </div>

        </div>
      ))}

    </main>
  )
}