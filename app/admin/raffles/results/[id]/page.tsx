"use client"

import {
  useEffect,
  useState
} from "react"
import { useParams } from "next/navigation"

import { supabase }
from "@/src/lib/supabase"

export default function RaffleResultDetailPage() {

  const params = useParams()

  const raffleId =
    params.id as string

  const [ticketCode, setTicketCode] =
    useState("")

  const [prizeTitle, setPrizeTitle] =
    useState("")

  const [prizePosition, setPrizePosition] =
    useState(1)

  const [visibilityMode, setVisibilityMode] =
    useState("hidden")
  const [closing,setClosing] = useState<any>(null)
  const [list,setList] = useState<any>(null)
  const [readError,setReadError] = useState(false)
  const clp = (value:number) => "$" + Number(value).toLocaleString("es-CL",{maximumFractionDigits:2})

  const [loading, setLoading] =
    useState(false)

const [results, setResults] =
  useState<any[]>([])

const [loadingResults, setLoadingResults] =
  useState(true)

  useEffect(() => {

  loadResults()

}, [])
 
async function loadResults() {

  try {

    setLoadingResults(true)

    const {
      data: { session }
    } =
      await supabase.auth.getSession()

    const response =
      await fetch(

        `/api/admin/raffles/results?raffle_id=${raffleId}`,

        {
          headers: {

            Authorization:
              `Bearer ${session?.access_token}`

          }
        }
      )

    const json =
      await response.json()

    if (!response.ok) throw new Error("results_unavailable")
    setReadError(false)
    setClosing(json.closing)
    setList(json.list)
    setResults(
      json.results || []
    )

  } catch (error) {

    setReadError(true)

  } finally {

    setLoadingResults(false)

  }
}

async function updateVisibility(
  resultId: string,
  mode: "public" | "hidden"
) {

  try {

    const {
      data: { session }
    } =
      await supabase.auth.getSession()

    const response =
      await fetch(
        `/api/admin/raffles/results/${resultId}`,
        {
          method: "PATCH",

          headers: {

            "Content-Type":
              "application/json",

            Authorization:
              `Bearer ${session?.access_token}`

          },

          body: JSON.stringify({

            visibility_mode: mode

          })

        }
      )

    if (!response.ok) {

      alert(
        "Error actualizando visibilidad"
      )

      return
    }

    await loadResults()

  } catch (error) {

    console.error(error)

  }
}

async function updateDelivery(
  resultId: string,
  status: string
) {
  if (!window.confirm("¿Confirmas que el premio ya fue entregado? Se guardarán la fecha y tu usuario. El ganador ya no se podrá eliminar.")) return

  try {

    const {
      data: { session }
    } =
      await supabase.auth.getSession()

    const response =
      await fetch(
        `/api/admin/raffles/results/${resultId}`,
        {
          method: "PATCH",

          headers: {

            "Content-Type":
              "application/json",

            Authorization:
              `Bearer ${session?.access_token}`

          },

          body: JSON.stringify({

            delivery_status:
              status

          })

        }
      )

    if (!response.ok) {

      alert(
        "Error actualizando entrega"
      )

      return
    }

    await loadResults()

  } catch (error) {

    console.error(error)

  }

}

async function addEvidence(
  resultId: string
) {
  if (!window.confirm("La evidencia tendrá un enlace público. Usa solo material autorizado sin datos de contacto, bancarios ni documentos privados. ¿Continuar?")) return

  const input =
    document.createElement(
      "input"
    )

  input.type = "file"

  input.accept =
    "image/*,video/*"

  input.onchange =
    async () => {

      const file =
        input.files?.[0]

      if (!file) {
        return
      }

      try {

        const {
          data: { session }
        } =
          await supabase.auth
            .getSession()

        const extension =
  file.name
    .split(".")
    .pop()

const fileName =
  `${Date.now()}-${crypto.randomUUID()}.${extension}`

const path =
  `results/${fileName}`

const {
  error: uploadError
} =
  await supabase.storage
    .from(
      "raffle-evidence"
    )
    .upload(
      path,
      file,
      {
        contentType:
          file.type
      }
    )

if (uploadError) {

  console.error(
    uploadError
  )

  alert(
    "Error subiendo archivo"
  )

  return
}

const {
  data: publicData
} =
  supabase.storage
    .from(
      "raffle-evidence"
    )
    .getPublicUrl(
      path
    )

const uploadJson = {

  url:
    publicData.publicUrl

}

const currentResult =
  results.find(
    item =>
      item.id === resultId
  )

const existingImages =
  currentResult?.evidence_images || []

const existingVideos =
  currentResult?.evidence_videos || []

const payload =
  file.type.startsWith(
    "video/"
  )

    ? {

        evidence_videos: [

          ...existingVideos,

          uploadJson.url

        ]

      }

    : {

        evidence_images: [

          ...existingImages,

          uploadJson.url

        ]

      }

const response =
  await fetch(
    `/api/admin/raffles/results/${resultId}`,
    {
      method: "PATCH",

      headers: {

        "Content-Type":
          "application/json",

        Authorization:
          `Bearer ${session?.access_token}`

      },

      body: JSON.stringify(
        payload
      )

    }
  )

        if (!response.ok) {

          alert(
            "Error guardando evidencia"
          )

          return
        }

        await loadResults()

        alert(
  "Evidencia cargada correctamente"
)

      } catch (error) {

        console.error(error)

      }
    }

  input.click()

}

async function deleteWinner(
  resultId: string
) {

  const confirmed =
    window.confirm(
      "¿Eliminar ganador?"
    )

  if (!confirmed) {
    return
  }

  try {

    const {
      data: { session }
    } =
      await supabase.auth.getSession()

    const response =
      await fetch(
        `/api/admin/raffles/results/${resultId}`,
        {
          method: "DELETE",

          headers: {

            Authorization:
              `Bearer ${session?.access_token}`

          }
        }
      )

    if (!response.ok) {

      alert(
        "Error eliminando ganador"
      )

      return
    }

    await loadResults()

  } catch (error) {

    console.error(error)

  }
}

async function registerWinner() {
  if (readError || !list || loadingResults) {
    alert("Comprueba el listado oficial en Exportaciones antes de registrar un ganador.")
    return
  }
  if (visibilityMode === "public" && !window.confirm("¿Publicar el nombre del ganador y el código de su ticket?")) return

  try {

    setLoading(true)

    const {
      data: { session }
    } =
      await supabase.auth.getSession()

    const response =
      await fetch(
        "/api/admin/raffles/results",
        {
          method: "POST",

          headers: {

            "Content-Type":
              "application/json",

            Authorization:
              `Bearer ${session?.access_token}`

          },

          body: JSON.stringify({

            raffle_id:
              raffleId,

            ticket_code:
              ticketCode.trim().toUpperCase(),

            prize_position:
              Number(
                prizePosition
              ),

            prize_title:
              prizeTitle,

            visibility_mode:
              visibilityMode

          })
        }
      )

    const json =
      await response.json()

    if (!response.ok) {

      alert(
        json.error ||
        "Error"
      )

      return
    }

    alert(
      "Ganador registrado correctamente"
    )

    await loadResults()

    setTicketCode("")
    setPrizeTitle("")
    setPrizePosition(1)
    setVisibilityMode("hidden")

  } catch (error) {

    console.error(error)

    alert(
      "Error inesperado"
    )

  } finally {

    setLoading(false)

  }
}

  return (

    <div className="p-6 space-y-6">

      <div>

        <h1 className="text-3xl font-bold">

          Registro de ganadores

        </h1>

        <p className="text-[#002314] mt-2">

          Ingresa el código elegido por AppSorteos y su posición. Usa la misma lista que descargaste en Exportaciones.

        </p>

      </div>

      {readError ? <p role="alert">No se pudo cargar el cierre. Actualiza la página.</p> :
        !loadingResults && <section className="rounded-2xl border border-[#002314]/20 p-6 space-y-3">
          <h2 className="text-xl font-bold">Cierre de ventas</h2>
          {closing ? <>
            <p>Cuadratura guardada el {new Date(closing.closed_at).toLocaleString("es-CL",{timeZone:"America/Santiago"})} · Hora de Chile</p>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries({revenue:"Ventas", providerFees:"Pasarela", platformFees:"Plataforma",
                ivaFees:"IVA de plataforma",affiliateFees:"Afiliados",creatorNet:"Neto del organizador",
                balance:"Diferencia contable"}).map(([key,label]) =>
                <div key={key}><dt>{label}</dt><dd className="font-bold">{clp(closing.totals[key])}</dd></div>)}
            </dl>
            <p>{closing.totals.payments} pagos · {closing.totals.issued} tickets con bonos incluidos · {closing.totals.gifts} cortesías</p>
          </> : <p>Sin cuadratura de cierre guardada.</p>}
          <h2 className="text-xl font-bold">AppSorteos</h2>
          {list ? <p>{list.entry_count} participaciones · Identificador del archivo <strong>{list.list_hash.slice(0,12)}</strong></p>
            : <p>Falta descargar la lista oficial.</p>}
          <a className="underline" href="/admin/raffles/exports">Ir a Exportaciones</a>
          <p>Premios entregados · {results.filter(x=>x.delivery_status==="delivered").length} de {results.length} registrados</p>
        </section>}

      <div
        className="
          bg-[#EDE8FD]
          border
          border-[#002314]/20
          rounded-2xl
          p-6
          space-y-4
        "
      >

        <div>

          <label>

            Ticket ganador

          </label>

          <input

            value={ticketCode}

            onChange={e =>
              setTicketCode(
                e.target.value
              )
            }

            className="
              w-full
              mt-2
              px-4
              py-3
              rounded-xl
              bg-[#FAF9F5]
              border
              border-[#002314]/20
            "

            placeholder="desdecero/00115"
          />

        </div>

        <div>

          <label>

            Premio

          </label>

          <input

            value={prizeTitle}

            onChange={e =>
              setPrizeTitle(
                e.target.value
              )
            }

            className="
              w-full
              mt-2
              px-4
              py-3
              rounded-xl
              bg-[#FAF9F5]
              border
              border-[#002314]/20
            "

            placeholder="Primer Premio"
          />

        </div>

        <div>

          <label>

            Posición

          </label>

          <input

            type="number"

            min={1}

            value={prizePosition}

            onChange={e =>
              setPrizePosition(
                Number(
                  e.target.value
                )
              )
            }

            className="
              w-full
              mt-2
              px-4
              py-3
              rounded-xl
              bg-[#FAF9F5]
              border
              border-[#002314]/20
            "
          />

        </div>

        <div>

          <label>

            Visibilidad

          </label>

          <select

            value={visibilityMode}

            onChange={e =>
              setVisibilityMode(
                e.target.value
              )
            }

            className="
              w-full
              mt-2
              px-4
              py-3
              rounded-xl
              bg-[#FAF9F5]
              border
              border-[#002314]/20
            "
          >

            <option value="public">

              Publico

            </option>

            <option value="hidden">

              Oculto

            </option>

          </select>

        </div>

        <button

          disabled={loading || loadingResults || readError || !list}

          onClick={registerWinner}

          className="
            bg-green-600
            hover:bg-green-500
            px-5
            py-3
            rounded-xl
            disabled:opacity-50
          "
        >

          {loading
            ? "Guardando..."
            : "Registrar Ganador"}

        </button>

      </div>

      <div
        className="
          bg-[#EDE8FD]
          border
          border-[#002314]/20
          rounded-2xl
          p-6
        "
      >

        <h2
          className="
            text-xl
            font-bold
            mb-4
          "
        >
          Ganadores Registrados
        </h2>

        {loadingResults && (

          <p>
            Cargando...
          </p>

        )}

        {!loadingResults &&
          results.length === 0 && (

          <p>
            Sin ganadores registrados
          </p>

        )}

        {!loadingResults &&
          results.map(result => (

            <div
              key={result.id}
              className="
                border-b
                border-[#002314]/20
                py-4
              "
            >

              <div>

                <strong>
                  {result.prize_title}
                </strong>

              </div>

              <div>

                Ticket:
                {" "}
                {result.ticket_code}

              </div>

              <div>

                Posición:
                {" "}
                {result.prize_position}

              </div>

              <div>

                Ganador:
                {" "}
                {result.winner_name}

              </div>

              <div>

                Visibilidad:
                {" "}
                {result.visibility_mode}

              </div>

<div>

  Entrega:
  {" "}
  {result.delivery_status === "delivered" ? "Entregado" : "Pendiente"}
  {result.delivered_at && " · " + new Date(result.delivered_at).toLocaleString("es-CL",{timeZone:"America/Santiago"})}

</div>

<div>

  Notas:
  {" "}
  {result.delivery_notes || "-"}

</div>

{result.evidence_images?.length > 0 && (

  <div className="mt-3">

    <div className="font-semibold mb-2">
      Evidencias
    </div>

    <div className="grid grid-cols-2 gap-2">

      {result.evidence_images.map(
        (
          image:string,
          index:number
        ) => (

          <img
            key={index}
            src={image}
            alt="evidencia"
            className="
              rounded-lg
              border
              border-[#002314]/20
            "
          />

        )
      )}

    </div>

  </div>

)}

{result.evidence_videos?.length > 0 && (

  <div className="mt-3">

    <div className="font-semibold mb-2">
      Videos
    </div>

    <div className="space-y-3">

      {result.evidence_videos.map(
        (
          video:string,
          index:number
        ) => (

          <video
            key={index}
            controls
            className="
              w-full
              rounded-lg
              border
              border-[#002314]/20
            "
          >
            <source src={video} />
          </video>

        )
      )}

    </div>

  </div>

)}
     
              <div
  className="
    flex
    gap-2
    mt-3
  "
>

  {result.visibility_mode === "hidden" ? (

    <button

      onClick={() =>
        updateVisibility(
          result.id,
          "public"
        )
      }

      className="
        bg-green-600
        hover:bg-green-500
        px-3
        py-2
        rounded-lg
      "
    >

      Hacer Público

    </button>

  ) : (

    <button

      onClick={() =>
        updateVisibility(
          result.id,
          "hidden"
        )
      }

      className="
        bg-yellow-600
        hover:bg-yellow-500
        px-3
        py-2
        rounded-lg
      "
    >

      Ocultar

    </button>

  )}

<button hidden={result.delivery_status==="delivered"}

  onClick={() =>
    updateDelivery(
      result.id,
      "delivered"
    )
  }

  className="
    bg-[#7048E8] text-white
    hover:bg-[#002314]
    px-3
    py-2
    rounded-lg
  "
>

  Marcar Entregado

</button>

<button

  onClick={() =>
    addEvidence(
      result.id
    )
  }

  className="
    bg-[#7048E8] text-white
    hover:bg-[#002314]
    px-3
    py-2
    rounded-lg
  "
>

  Agregar Evidencia

</button>

<button hidden={result.delivery_status==="delivered"}

  onClick={() =>
    deleteWinner(
      result.id
    )
  }

  className="
    bg-red-600
    hover:bg-red-500
    px-3
    py-2
    rounded-lg
  "
>

  Eliminar

</button>

</div>

            </div>

          ))}

            </div>

    </div>

  )

}