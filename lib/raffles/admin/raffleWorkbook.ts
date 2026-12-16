import writeXlsxFile, { type Row } from "write-excel-file/node"

type RecordRow = Record<string, unknown>

// Only export scalar values. Never interpret customer text as formulas or
// spread nested payment metadata into a workbook.
function sheet(name: string, records: RecordRow[]) {
  const columns = new Set<string>()
  for (const record of records) {
    for (const key of Object.keys(record)) columns.add(key)
  }
  const keys = Array.from(columns)
  const data: Row[] = keys.length ? [keys] : []
  for (const record of records) {
    data.push(keys.map(key => {
      const value = record[key]
      if (typeof value === "string") return { type: String, value }
      if (typeof value === "number" || typeof value === "boolean") return value
      return null
    }))
  }
  return { sheet: name, data }
}

export function raffleWorkbook(metadata: RecordRow, tickets: RecordRow[],
  financial?: { orders: RecordRow[], payments: RecordRow[], ledger: RecordRow[] }) {
  const sheets = [sheet("metadata", [metadata]), sheet("tickets", tickets)]
  if (financial) {
    sheets.push(sheet("orders", financial.orders), sheet("payments", financial.payments),
      sheet("ledger", financial.ledger))
  }
  return writeXlsxFile(sheets).toArrayBuffer()
}
