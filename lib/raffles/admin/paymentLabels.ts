export function paymentProviderLabel(provider?: string | null) {
  const value = provider?.trim()
  switch (value?.toLowerCase()) {
    case "payku": return "Payku"
    case "payku-sandbox": return "Payku (prueba)"
    case "flow": return "Flow (histórico)"
    default: return value || "Sin registro"
  }
}

export function movementDirection(direction?: string | null) {
  if (direction === "in") return "Entrada"
  if (direction === "out") return "Salida"
  return direction || "Sin registro"
}
