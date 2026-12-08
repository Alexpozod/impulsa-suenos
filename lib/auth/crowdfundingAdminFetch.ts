"use client"

import { supabase } from "@/src/lib/supabase"

// Only same-origin Crowdfunding admin endpoints may receive the session token.
export async function crowdfundingAdminFetch(path: string, init: RequestInit = {}) {
  const url = new URL(path, window.location.origin)
  if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/admin/") ||
      url.pathname === "/api/admin/raffles" || url.pathname.startsWith("/api/admin/raffles/")) {
    throw new Error("Ruta administrativa no permitida")
  }
  const { data: { session }, error } = await supabase.auth.getSession()
  if (error || !session?.access_token) throw new Error("Sesión no válida")
  const headers = new Headers(init.headers)
  headers.set("Authorization", `Bearer ${session.access_token}`)
  if (typeof init.body === "string" && !headers.has("Content-Type")) headers.set("Content-Type", "application/json")
  const response = await fetch(url.pathname + url.search, { ...init, headers, cache: "no-store", redirect: "error" })
  if (!response.ok) throw new Error(`Error de solicitud administrativa (HTTP ${response.status})`)
  return response
}

export async function downloadCrowdfundingAdminCSV(path: string) {
  try {
    const response = await crowdfundingAdminFetch(path)
    if (!response.headers.get("content-type")?.includes("text/csv")) throw new Error("Formato de exportación inesperado")
    const url = URL.createObjectURL(await response.blob())
    const link = document.createElement("a")
    link.href = url
    link.download = "impulsasuenos_contabilidad.csv"
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error) {
    alert(error instanceof Error ? error.message : "No se pudo descargar el CSV")
  }
}
