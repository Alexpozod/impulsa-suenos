// Admin exports of closed raffles. Never return a partial sheet on read failure.
export async function readExport<T>(page:(start:number,end:number)=>PromiseLike<{data:T[]|null,error:unknown}>) {
  const rows:T[]=[]
  for (;;) {
    const result=await page(rows.length, rows.length+499)
    if (result.error || !result.data) throw result.error || new Error("Incomplete export")
    if (!result.data.length) return {data:rows,error:null}
    rows.push(...result.data)
  }
}
