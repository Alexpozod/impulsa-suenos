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
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [search, setSearch] = useState("")
  const [expandedBank, setExpandedBank] = useState<string | null>(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('user')

  useEffect(() => {
    load()
  }, [])

  const load = async () => {
    try {
      const res = await adminFetch('/api/admin/users')
      if (!res.ok) throw new Error("No autorizado o error cargando usuarios")
      const data = await res.json()
      setUsers(data || [])
    } catch (err) {
      alert("Error cargando usuarios")
    }
  }

  /* =========================
     🧑‍💼 CREAR USUARIO
  ========================= */
  const createUser = async () => {

    if (!email || !password) {
      return alert("Completa email y password")
    }

    setCreating(true)

    try {
  const res = await adminFetch('/api/admin/users/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, role })
  })

  const json = await res.json()

  if (json.error) {
    alert(json.error)
  } else {
    alert("✅ Usuario creado")
    setEmail('')
    setPassword('')
    setRole('user')
    load()
  }

} catch {
  alert("Error creando usuario")
} finally {
  setCreating(false)
}
  }

  /* =========================
     🔄 CAMBIAR ROL
  ========================= */
  const updateRole = async (user_id: string, role: string) => {

    if (!confirm(`Cambiar rol a ${role}?`)) return

    setLoadingId(user_id)

    try {
      const res = await adminFetch('/api/admin/users', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ user_id, role })
})

const json = await res.json()

if (!res.ok) {
  alert(json.error || "Error actualizando rol")
  return
}

alert("✅ Rol actualizado")

    } catch {
      alert("Error actualizando rol")
    }

    setLoadingId(null)
    load()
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

      {/* =========================
          CREAR USUARIO
      ========================= */}
      <div className="bg-slate-900 p-5 rounded-xl space-y-3">

        <h2 className="font-semibold">Crear usuario</h2>

        <input
          placeholder="Email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          className="w-full p-2 rounded bg-slate-800 outline-none"
        />

        <input
          placeholder="Password"
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          className="w-full p-2 rounded bg-slate-800 outline-none"
        />

        <select
          value={role}
          onChange={e => setRole(e.target.value)}
          className="w-full p-2 rounded bg-slate-800"
        >
          <option value="user">User</option>
          <option value="admin">Admin</option>
          <option value="contador">Contador</option>
        </select>

        <button
          onClick={createUser}
          disabled={creating}
          className="bg-primary text-white px-4 py-2 rounded hover:bg-primaryHover disabled:opacity-50"
        >
          {creating ? "Creando..." : "Crear usuario"}
        </button>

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

              <button
  onClick={() => updateRole(u.id, "admin")}
  disabled={loadingId === u.id}
  className={`px-3 py-1 rounded text-sm ${
    u.role === "admin"
      ? "bg-primary text-white"
      : "bg-red-500/20 border border-red-500/30 text-red-400 hover:bg-red-500/30"
  } disabled:opacity-50`}
>
  Admin
</button>

              <button
  onClick={() => updateRole(u.id, "contador")}
  disabled={loadingId === u.id}
  className={`px-3 py-1 rounded text-sm ${
    u.role === "contador"
      ? "bg-primary text-white"
      : "bg-yellow-500/20 border border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/30"
  } disabled:opacity-50`}
>
  Contador
</button>

              <button
  onClick={() => updateRole(u.id, "user")}
  disabled={loadingId === u.id}
  className={`px-3 py-1 rounded text-sm ${
    u.role === "user"
      ? "bg-primary text-white"
      : "bg-slate-700 hover:bg-slate-600 text-white"
  } disabled:opacity-50`}
>
  User
</button>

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

            {loadingId === u.id && (
              <p className="text-xs text-slate-400 mt-2">
                Actualizando...
              </p>
            )}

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