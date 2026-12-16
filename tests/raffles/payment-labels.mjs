import test from "node:test"
import assert from "node:assert/strict"
import { paymentProviderLabel, movementDirection } from "../../lib/raffles/admin/paymentLabels.ts"
import { participation } from "../../lib/raffles/emails/brand.ts"
import { raffleWorkbook } from "../../lib/raffles/admin/raffleWorkbook.ts"

test("Payku labels do not reclassify other providers or movements", () => {
  assert.equal(paymentProviderLabel("payku"), "Payku")
  assert.equal(paymentProviderLabel("flow"), "Flow (histórico)")
  assert.equal(paymentProviderLabel(null), "Sin registro")
  assert.equal(paymentProviderLabel("other"), "other")
  assert.deepEqual(["in","out"].map(movementDirection), ["Entrada","Salida"])
})
test("Payku appears on its own confirmation only", () => {
  const tickets = [{ticket_code:"000014"}]
  const paid = participation("Sorteo", tickets, [], undefined, "payku")
  const legacy = participation("Sorteo", tickets, [])
  const gift = participation("Sorteo", tickets, [], {buyerName:"Persona"})
  for (const format of ["text","html"]) {
    assert.match(paid[format], /Payku/)
    assert.match(paid[format], /000014/)
    assert.doesNotMatch(legacy[format], /Payku/)
    assert.doesNotMatch(gift[format], /Payku/)
  }
})
test("exports support an empty financial sheet and a participants-only workbook",async()=>{
  const ticket = { ticket_code: "000014", name: "Prueba Ñ", price: 13000 }
  for (const extra of [undefined,{orders:[],payments:[],ledger:[]}]) {
    const result = await raffleWorkbook({valid_tickets:1}, [ticket], extra)
    assert.equal(Buffer.from(result).subarray(0,2).toString(), "PK")
  }
})
