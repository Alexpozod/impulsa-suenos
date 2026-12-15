"use client"

import {
  useEffect,
  useState
}
from "react"

import { supabase }
from "@/src/lib/supabase"

export default function RaffleExportsPage() {

  const [loading, setLoading] =
    useState(true)

  const [raffles, setRaffles] =
    useState<any[]>([])

  async function load() {

    try {

      setLoading(true)

      const {
        data: { session }
      } =
        await supabase.auth
          .getSession()

      const res =
        await fetch(
          "/api/admin/raffles/list?page=1&limit=100&status=ended",
          {
            headers: {

              Authorization:
                `Bearer ${session?.access_token}`

            }
          }
        )

      const json =
        await res.json()

      setRaffles(
        json?.raffles || []
      )

    } catch (error) {

      console.error(error)

    } finally {

      setLoading(false)
    }
  }

  useEffect(() => {

    load()

  }, [])

  async function exportJson(
    raffle_id: string, appsorteos=false
  ) {

    try {

      const {
        data: { session }
      } =
        await supabase.auth
          .getSession()

      const res =
        await fetch(
          "/api/admin/raffles/export",
          {

            method: "POST",

            headers: {

              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${session?.access_token}`

            },

            body: JSON.stringify({
              raffle_id, format:appsorteos?"appsorteos":"json"
            })

          }
        )

      if (!res.ok) {
        const json=await res.json()
        alert(json.error || "No se pudo descargar el listado")
        return
      }
      const blob = appsorteos ? await res.blob() : new Blob([JSON.stringify(await res.json(),null,2)],{type:"application/json"})
      const count=res.headers.get("X-Ticket-Count")
      const hash=res.headers.get("X-List-SHA256")
      const url =
        window.URL.createObjectURL(blob)

      const a =
        document.createElement("a")

      a.href = url

      a.download =
        appsorteos ? `AppSorteos-${raffle_id}-${count}-${hash?.slice(0,12)}.txt` : `participantes-${raffle_id}.json`

      a.click()

      window.URL.revokeObjectURL(url)
      if(appsorteos) alert(`Listado de ${count} participaciones. Comprueba que AppSorteos cargue esa misma cantidad antes de sortear.`)

    } catch (error) {

      console.error(error)

      alert("Export failed")
    }
  }

  async function exportExcel(
    raffle_id: string, full=false
  ) {

    try {

      const {
        data: { session }
      } =
        await supabase.auth
          .getSession()

      const res =
        await fetch(
          "/api/admin/raffles/export-excel",
          {

            method: "POST",

            headers: {

              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${session?.access_token}`

            },

            body: JSON.stringify({

  raffle_id,

  export_type: full ? "full" : "tickets"

})

          }
        )

      if (!res.ok) {

        const json =
          await res.json()

        alert(
          json?.error ||
          "Export failed"
        )

        return
      }

      const blob =
        await res.blob()

      const url =
        window.URL.createObjectURL(blob)

      const a =
        document.createElement("a")

      a.href = url

      a.download =
        full ? `auditoria-${raffle_id}.xlsx` : `participantes-${raffle_id}.xlsx`

      a.click()

      window.URL.revokeObjectURL(url)

    } catch (error) {

      console.error(error)

      alert("Export failed")
    }
  }

  return (

    <div className="space-y-5">

      {/* HEADER */}

      <div>

        <h1
          className="
            text-3xl
            font-bold
          "
        >
          Exportar participantes
        </h1>

        <p className="text-[#002314] mt-1">
          Para AppSorteos usa el TXT con un código por participación. Los archivos Excel y JSON incluyen datos privados y son de uso interno.
        </p>

      </div>

      {/* TABLE */}

      <div
        className="
          bg-[#EDE8FD]
          border border-[#002314]/20
          rounded-xl
          overflow-hidden
        "
      >

        <div className="overflow-x-auto">

          <table className="w-full">

            <thead
              className="
                bg-[#FAF9F5]
                border-b border-[#002314]/20
              "
            >

              <tr className="text-left">

                <th className="p-4">
                  Sorteo
                </th>

                <th className="p-4">
                  Estado
                </th>

                <th className="p-4">
                  Revenue
                </th>

                <th className="p-4">
                  Tickets
                </th>

                <th className="p-4">
                  Export
                </th>

              </tr>

            </thead>

            <tbody>

              {loading && (

                <tr>

                  <td
                    colSpan={5}
                    className="
                      p-10
                      text-center
                      text-[#002314]
                    "
                  >
                    Cargando...
                  </td>

                </tr>
              )}

              {!loading &&
                raffles.length === 0 && (

                <tr>

                  <td
                    colSpan={5}
                    className="
                      p-10
                      text-center
                      text-[#002314]
                    "
                  >
                    Sin sorteos finalizados
                  </td>

                </tr>
              )}

              {!loading &&
                raffles.map((raffle) => (

                <tr
                  key={raffle.id}
                  className="
                    border-b border-[#002314]/20
                  "
                >

                  <td className="p-4">

                    <div>

                      <p className="font-medium">
                        {raffle.title}
                      </p>

                      <p className="text-sm text-[#002314]">
                        /{raffle.slug}
                      </p>

                    </div>

                  </td>

                  <td className="p-4">

                    <StatusBadge
                      status={raffle.status}
                    />

                  </td>

                  <td className="p-4 font-semibold">

                    $
                    {Number(
                      raffle.revenue || 0
                    ).toLocaleString()}

                  </td>

                  <td className="p-4">

                    {Number(
                      raffle.sold_ticket_count || 0
                    ).toLocaleString()}

                  </td>

                  <td className="p-4">

                    <div
                      className="
                        flex flex-wrap gap-2
                      "
                    >

                      <button className="rounded-xl bg-[#002314] text-white text-sm px-3 py-2" onClick={()=>exportJson(raffle.id,true)}>AppSorteos · TXT</button>
                      <button className="rounded-xl bg-[#EDE8FD] text-sm px-3 py-2" onClick={()=>exportExcel(raffle.id,true)}>Auditoría completa</button>
                      <button
                        onClick={() =>
                          exportJson(
                            raffle.id
                          )
                        }
                        className="
                          px-3 py-2
                          rounded-xl
                          bg-[#EDE8FD]
                          hover:bg-[#EDE8FD]
                          text-sm
                        "
                      >
                        JSON
                      </button>

                      <button
                        onClick={() =>
                          exportExcel(
                            raffle.id
                          )
                        }
                        className="
                          px-3 py-2
                          rounded-xl
                          bg-[#7048E8] text-white
                          hover:bg-[#002314]
                          text-sm
                        "
                      >
                        Participantes · Excel
                      </button>

                    </div>

                  </td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      </div>

    </div>
  )
}

function StatusBadge({
  status
}: any) {

  return (

    <div
      className="
        inline-flex
        px-3 py-1
        rounded-full
        text-xs
        border border-white/10
        bg-red-100/30
        text-red-800
      "
    >
      {status}
    </div>
  )
}