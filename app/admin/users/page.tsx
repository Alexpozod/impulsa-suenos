'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/src/lib/supabase'

async function adminFetch(path: string, init: RequestInit = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error("Sesión no válida")
  const headers = new Headers(init.headers)
  headers.set("Authorization", `Bearer ${session.access_token}`)
  return fetch(path, { ...init, headers })
}

export default function AdminUsers() {

  const [users, setUsers] = useState<any[]>([])
  const [search, setSearch] = useState("")
  const [expandedBank, setExpandedBank] = useState<string | null>(null)


  useEffect(() => {
    load()
  }, [])

  const load = async () => {
    try {
      const res = await adminFetch('/api/admin/users')
      if (!res.ok) throw new Error("No autorizado o error cargando usuarios")
      const data = await res.json()
      if (!Array.isArray(data)) throw new Error("Respuesta inválida")
      setUsers(data)
    } catch (err) {
      alert("Error cargando usuarios")
    }
  }

  return (
    <main className="p-6 bg-slate-950 text-white min-h-screen space-y-8">

      <h1 className="text-2xl font-bold">
        👥 Gestión de Usuarios
      </h1>

<div className="grid md:grid-cols-4 gap-4">

  <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
    <p className="text-sm text-slate-400">Total</p>
    <p className="text-2xl font-bold">
      {users.length}
    </p>
  </div>

  <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
    <p className="text-sm text-slate-400">Admins</p>
    <p className="text-2xl font-bold text-red-400">
      {users.filter(u => u.role === "admin").length}
    </p>
  </div>

  <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
    <p className="text-sm text-slate-400">Contadores</p>
    <p className="text-2xl font-bold text-yellow-300">
      {users.filter(u => u.role === "contador").length}
    </p>
  </div>

  <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
    <p className="text-sm text-slate-400">Users</p>
    <p className="text-2xl font-bold text-green-400">
      {users.filter(u => !u.role || u.role === "user").length}
    </p>
  </div>

</div>

      <div className="bg-slate-900 p-5 rounded-xl space-y-2">
        <h2 className="font-semibold">Gestión de accesos</h2>
        <p className="text-sm text-slate-300">El alta administrativa y los cambios de rol están temporalmente deshabilitados por la separación de permisos entre Crowdfunding y Sorteos. El registro público sigue disponible.</p>
      </div>

<div>

  <input
    type="text"
    placeholder="Buscar usuario..."
    value={search}
    onChange={(e) => setSearch(e.target.value)}
    className="
      w-full
      bg-slate-900
      border
      border-slate-800
      rounded-xl
      px-4
      py-3
      text-sm
      text-white
      outline-none
      focus:border-primary
    "
  />

</div>

      {/* =========================
          LISTA USUARIOS
      ========================= */}
      <div className="space-y-3">

        {users.length === 0 && (
          <p className="text-slate-400">
            No hay usuarios
          </p>
        )}

        {users
  .filter((u) =>

    (u.email || "")
      .toLowerCase()
      .includes(search.toLowerCase())

    ||

    (u.role || "user")
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  .map(u => (
          <div key={u.id} className="bg-slate-900 p-4 rounded-xl">

            <p className="font-bold">{u.email}</p>

            <div className="mb-3">

  <span
    className={`px-2 py-1 rounded-full text-xs font-medium border

      ${
        u.role === "admin"
          ? "bg-red-500/10 border-red-500/30 text-red-300"

        : u.role === "contador"
          ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-300"

        : "bg-green-500/10 border-green-500/30 text-green-300"
      }

    `}
  >
    {u.role || "user"}
  </span>

</div>

            <div className="flex gap-2 flex-wrap">

              <span className="text-xs text-slate-400">Rol: solo consulta</span>

<button
  onClick={() =>
    setExpandedBank(
      expandedBank === u.id ? null : u.id
    )
  }
  className="
    px-3
    py-1
    rounded
    text-sm
    bg-blue-500/20
    border
    border-blue-500/30
    text-blue-300
    hover:bg-blue-500/30
  "
>
  {expandedBank === u.id
    ? "Ocultar banco"
    : "Ver banco"}
</button>

            </div>


{expandedBank === u.id && (

  <div className="
    mt-4
    border
    border-slate-700
    rounded-xl
    p-4
    bg-slate-950/50
    space-y-2
  ">

    <h3 className="font-semibold text-sm text-white">
      🏦 Datos bancarios
    </h3>

    <div className="grid md:grid-cols-2 gap-3 text-sm">

      <div>
        <p className="text-slate-400">
          Banco
        </p>

        <p className="text-white">
          {u.bank_name || "No registrado"}
        </p>
      </div>

      <div>
        <p className="text-slate-400">
          Tipo cuenta
        </p>

        <p className="text-white">
          {u.account_type || "No registrado"}
        </p>
      </div>

      <div>
        <p className="text-slate-400">
          Número cuenta
        </p>

        <p className="text-white break-all">
          {u.account_number || "No registrado"}
        </p>
      </div>

      <div>
        <p className="text-slate-400">
          Titular
        </p>

        <p className="text-white">
          {u.holder_name || "No registrado"}
        </p>
      </div>

      <div>
        <p className="text-slate-400">
          RUT
        </p>

        <p className="text-white">
          {u.rut || "No registrado"}
        </p>
      </div>

    </div>

  </div>

)}

          </div>
        ))}

      </div>

    </main>
  )
}