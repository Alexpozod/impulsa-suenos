import { createHash } from "node:crypto"
export function drawList(entries: {ticket_code:string}[]) {
  const codes=entries.map(e=>e.ticket_code)
  if (!codes.length) throw new Error("No hay participaciones válidas para exportar.")
  if (codes.some(c=>typeof c!=="string" || !/^[A-Za-z0-9][A-Za-z0-9_/-]*$/.test(c)) ||
      new Set(codes).size!==codes.length) throw new Error("Hay códigos inválidos o repetidos.")
  const body=codes.join("\n")
  return {body, hash:createHash("sha256").update(body,"utf8").digest("hex")}
}
