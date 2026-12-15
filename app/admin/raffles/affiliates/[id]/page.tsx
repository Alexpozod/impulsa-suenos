"use client";
import { raffleAdminFetch } from "@/lib/raffles/admin/raffleAdminFetch"

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/src/lib/supabase";

import {
  ArrowLeft,
  Copy,
  DollarSign,
  Users,
  ShoppingCart,
  TrendingUp,
  Clock,
  Search,
  Eye,
} from "lucide-react";

function showCopied(message: string) {

  if ("Notification" in window) {

    if (Notification.permission === "granted") {

      new Notification(message);

      return;

    }

    if (Notification.permission !== "denied") {

      Notification.requestPermission().then(permission => {

        if (permission === "granted") {

          new Notification(message);

        } else {

          alert(message);

        }

      });

      return;

    }

  }

  alert(message);

}

export default function AffiliateDetailPage() {
  const params = useParams();

  const affiliateId = params.id as string;

const [buyerModalOpen, setBuyerModalOpen] = useState(false);

const [profileModalOpen, setProfileModalOpen] =
useState(false);

const [dashboard, setDashboard] = useState<any>(null);

const [loading, setLoading] = useState(true);
const [dashboardError, setDashboardError] = useState<string | null>(null);

const [selectedSale, setSelectedSale] = useState<any>(null);

const [selectedPayout, setSelectedPayout] = useState<any>(null);

const [search, setSearch] = useState("");

const [statusFilter, setStatusFilter] = useState("Todos");

const [sales, setSales] = useState<any[]>([]);

const [salesPage, setSalesPage] = useState(1);

const [salesTotalPages, setSalesTotalPages] = useState(1);

const [salesLoading, setSalesLoading] = useState(false);

const filteredSales =
sales.filter((sale:any)=>{

if(statusFilter==="Pagados"){

return sale.paymentStatus==="paid" ||
sale.paymentStatus==="approved"

}

if(statusFilter==="Pendientes"){

return sale.paymentStatus==="pending"

}

if(statusFilter==="Fallidos"){

return sale.paymentStatus==="failed"

}

return true

}).filter((sale:any)=>{

const q = search.toLowerCase()

if(!q) return true

return(

sale.buyerName?.toLowerCase().includes(q) ||

sale.buyerEmail?.toLowerCase().includes(q) ||

sale.buyerPhone?.toLowerCase().includes(q) ||

sale.id?.toLowerCase().includes(q) ||

sale.paymentReference?.toLowerCase().includes(q)

)

})

const loadSales = useCallback(async (page: number) => {

  setSalesLoading(true);

  try {

    const response =
      await raffleAdminFetch(
        `/api/admin/raffles/affiliates/${affiliateId}/sales?page=${page}`
      );

    const json =
      await response.json();

    setSales(json.rows ?? []);

    setSalesPage(json.page ?? 1);

    setSalesTotalPages(json.totalPages ?? 1);

  }

  catch (error) {

    console.error(error);

  }

  finally {

    setSalesLoading(false);

  }

}, [affiliateId]);

useEffect(() => {
  const controller = new AbortController();

  async function loadDashboard() {
    setLoading(true);
    setDashboardError(null);

    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session?.access_token) {
        throw new Error("Inicia sesión para ver el detalle del afiliado.");
      }

      const response = await raffleAdminFetch(
        `/api/admin/raffles/affiliates/${affiliateId}`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
          signal: controller.signal,
        }
      );

      if (response.status === 401) {
        throw new Error("Tu sesión no es válida. Vuelve a iniciar sesión.");
      }
      if (response.status === 403) {
        throw new Error("No tienes permiso para ver el detalle del afiliado.");
      }
      if (!response.ok) {
        throw new Error("No se pudo cargar el detalle del afiliado.");
      }

      const json = await response.json();
      if (controller.signal.aborted) return;

      setDashboard(json);
      await loadSales(1);
    } catch (error) {
      if (controller.signal.aborted) return;
      setDashboard(null);
      setDashboardError(error instanceof Error ? error.message : "No se pudo cargar el detalle del afiliado.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  void loadDashboard();
  return () => controller.abort();
}, [affiliateId, loadSales]);

if (loading) {

  return (

    <div className="p-10">

      Cargando...

    </div>

  );

}

  if (dashboardError) {
    return (
      <div className="space-y-4 p-10">
        <Link
          href="/admin/raffles/affiliates"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-[#002314]"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </Link>
        <p role="alert">{dashboardError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">

      {/* Header */}

      <div className="space-y-5">

  <Link
    href="/admin/raffles/affiliates"
    className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-[#002314]"
  >
    <ArrowLeft className="h-4 w-4" />
    Volver
  </Link>

  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">

    <div className="space-y-3">

      <div className="flex items-center gap-3">

        <div className="flex items-center gap-3">

  <h1 className="text-4xl font-bold">

    {dashboard?.affiliate?.name}

  </h1>

  <span className="rounded-full bg-green-500/15 text-green-800 px-3 py-1 text-xs font-semibold border border-green-500/30">

    {dashboard?.affiliate?.active ? "ACTIVO" : "INACTIVO"}

  </span>

</div>

      </div>
      
<div className="flex flex-wrap gap-3">

  <span className="rounded-full border px-3 py-1 text-xs">

    {dashboard?.affiliate?.referralType === "affiliate"
    ? "Afiliado"
    : "Referido"}

    </span>

  <span className="rounded-full border px-3 py-1 text-xs">

    Comisión {dashboard?.affiliate?.commissionPercent}%

  </span>

  <span className="rounded-full border px-3 py-1 text-xs">

    Código {dashboard?.affiliate?.code}

  </span>

</div>

<a
href={`https://sorteos.impulsasuenos.com/raffles?aff=${dashboard?.affiliate?.code}`}
target="_blank"
rel="noopener noreferrer"
className="font-mono text-[#7048E8] text-sm break-all hover:underline"
>

{`https://sorteos.impulsasuenos.com/raffles?aff=${dashboard?.affiliate?.code}`}

</a>

<div className="flex flex-wrap gap-6 text-sm text-muted-foreground">

<div>

Última venta

<span className="text-[#002314] ml-2">

{dashboard?.lastSale?.createdAt
? new Date(
dashboard.lastSale.createdAt
).toLocaleString("es-CL")
: "Sin ventas"}

</span>

</div>

<div>

Actualizado

<span className="text-[#002314] ml-2">

{dashboard?.generatedAt
? new Date(
dashboard.generatedAt
).toLocaleString("es-CL")
: "-"}

</span>

</div>

</div>

    </div>

    <div className="flex flex-wrap gap-3">

      <button
  onClick={async () => {

    await navigator.clipboard.writeText(
      dashboard?.affiliate?.code ?? ""
    );

    showCopied("Código copiado al portapapeles");

}}
    className="border rounded-lg px-4 py-2 flex items-center gap-2 hover:bg-white/5"
    >

        <Copy className="w-4 h-4"/>

        Copiar Código

        </button>

        <button
            onClick={() => setProfileModalOpen(true)}
            className="
              border
              rounded-lg
              px-4
              py-2
              flex
              items-center
              gap-2
              hover:bg-white/5
            "
          >

            <Eye className="w-4 h-4" />

            Datos Personales

          </button>

      <button
          onClick={async () => {

            await navigator.clipboard.writeText(
        `https://sorteos.impulsasuenos.com/raffles?aff=${dashboard?.affiliate?.code}`
        );

            showCopied("Link copiado al portapapeles");

        }}
            className="border rounded-lg px-4 py-2 flex items-center gap-2 hover:bg-white/5"
            >

            <Copy className="w-4 h-4"/>

            Copiar Link

            </button>
                        
      {/* Botón temporal eliminado.
   El modal se abrirá desde la tabla de compras. */}

    </div>

  </div>

</div>

      {/* Información del influencer ya incluida en el Header */}

      {/* KPIs */}

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">

        <Card
        title="Ventas"
        value={String(dashboard?.stats?.paidOrders ?? 0)}
          icon={<ShoppingCart className="w-5 h-5" />}
        />

        <Card
            title="Revenue"
            value={`$${Number(
                dashboard?.stats?.revenue ?? 0
            ).toLocaleString("es-CL")}`}
          icon={<TrendingUp className="w-5 h-5" />}
        />

        <Card
            title="Comisión Generada"
            value={`$${Number(
                dashboard?.stats?.generatedCommission ?? 0
            ).toLocaleString("es-CL")}`}
          icon={<DollarSign className="w-5 h-5" />}
        />

        <Card
                title="Pendiente Pago"
                value={`$${Number(
                  dashboard?.stats?.pendingCommission ?? 0
                ).toLocaleString("es-CL")}`}
                icon={<Clock className="w-5 h-5" />}
              />

        <Card
                title="Pagado"
                value={`$${Number(
                    dashboard?.stats?.paidCommission ?? 0
                ).toLocaleString("es-CL")}`}
          icon={<Users className="w-5 h-5" />}
        />

        <Card
                title="CTR"
                value={`${
                    dashboard?.stats?.clicks
                    ? Math.round(
                        (dashboard.stats.beginCheckout /
                            dashboard.stats.clicks) *
                            100
                        )
                    : 0
                }%`}
            icon={<TrendingUp className="w-5 h-5" />}
            />

            <Card
                title="Conversión"
                value={`${
                    dashboard?.stats?.clicks
                    ? Math.round(
                        (dashboard.stats.paidOrders /
                            dashboard.stats.clicks) *
                            100
                        )
                    : 0
                }%`}
            icon={<TrendingUp className="w-5 h-5" />}
            />

      </div>

      {/* Historial Comercial */}

<Section title="Historial Comercial">

  <div className="space-y-5">

    <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">

      <div className="relative w-full lg:max-w-md">

        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />

        <input
            value={search}
            onChange={(e)=>setSearch(e.target.value)}
            placeholder="Buscar por nombre, correo, teléfono, Order o Payment..."
            className="w-full rounded-lg border bg-transparent pl-10 pr-4 py-2 outline-none focus:ring-2 focus:ring-primary"
            />

      </div>

      <div className="flex flex-wrap gap-2">

        <div className="flex flex-wrap gap-2">

            {[
                "Todos",
                "Pagados",
                "Pendientes",
                "Fallidos"
                ].map(status=>(

                <button
                key={status}
                onClick={()=>setStatusFilter(status)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                statusFilter===status
                ? "bg-[#7048E8] text-white border-sky-500 text-white"
                : "hover:bg-white/5"
                }`}
                >

                {status}

                </button>

                ))}
           
            </div>

      </div>

    </div>

    <div className="overflow-auto">

      <table className="w-full">

        <thead>

          <tr className="text-left text-sm text-muted-foreground border-b">

            <th className="pb-4">Fecha</th>

            <th className="pb-4">Cliente</th>

            <th className="pb-4">Sorteo</th>

            <th className="pb-4">Tickets</th>

            <th className="pb-4">Compra</th>

            <th className="pb-4">Comisión</th>

            <th className="pb-4">Estado</th>

            <th className="pb-4 text-center">Ver</th>

          </tr>

        </thead>

        <tbody>

{filteredSales.map((sale:any)=>(

<tr
  key={sale.id}
  className="border-b border-white/5 hover:bg-white/5 transition-colors"
>

<td className="py-4">

{new Date(sale.createdAt).toLocaleDateString("es-CL")}

</td>

<td>

<div className="space-y-1">

<div className="font-semibold">

{sale.buyerName}

</div>

<div className="text-sm text-muted-foreground">

{sale.buyerEmail}

</div>

<div className="text-xs text-muted-foreground">

{sale.buyerPhone}

</div>

</div>

</td>

<td>

{sale.raffleTitle ?? "-"}

</td>

<td>

<span className="rounded-full border px-3 py-1 text-xs">

{sale.quantity} Tickets

</span>

</td>

<td className="font-medium">

{"$" + Number(sale.total).toLocaleString("es-CL")}

</td>

<td className="text-green-800 font-medium">

{"$" + Number(
  sale.commission ?? 0
).toLocaleString("es-CL")}

</td>

<td>

<span
className={`rounded-full px-3 py-1 text-xs ${
sale.paymentStatus==="paid" ||
sale.paymentStatus==="approved"
? "bg-green-500/15 text-green-800 border border-green-500/30"
: sale.paymentStatus==="pending"
? "bg-yellow-500/15 text-yellow-800 border border-yellow-500/30"
: "bg-red-500/15 text-red-800 border border-red-500/30"
}`}
>

{sale.paymentStatus==="approved"
? "Pagado"
: sale.paymentStatus==="paid"
? "Pagado"
: sale.paymentStatus==="pending"
? "Pendiente"
: sale.paymentStatus==="failed"
? "Fallido"
: sale.paymentStatus==="cancelled"
? "Cancelado"
: sale.paymentStatus}

</span>

</td>

<td className="text-center">

<button
onClick={() => {

setSelectedSale(sale);

setBuyerModalOpen(true);

}}
className="rounded-lg border px-3 py-2 text-sm hover:bg-white/5 flex items-center gap-2"
>

<Eye className="w-4 h-4"/>

Detalles

</button>

</td>

</tr>

))}

</tbody>

      </table>

    </div>

    <div className="mt-6 flex items-center justify-between">

  <div className="text-sm text-muted-foreground">

    Página {salesPage} de {salesTotalPages}

  </div>

  <div className="flex gap-2">

    <button
      disabled={salesPage <= 1 || salesLoading}
      onClick={() => loadSales(salesPage - 1)}
      className="rounded-lg border px-4 py-2 disabled:opacity-40 hover:bg-white/5"
    >
      Anterior
    </button>

    <button
      disabled={
        salesPage >= salesTotalPages ||
        salesLoading
      }
      onClick={() => loadSales(salesPage + 1)}
      className="rounded-lg border px-4 py-2 disabled:opacity-40 hover:bg-white/5"
    >
      Siguiente
    </button>

  </div>

</div>

  </div>

</Section>
          
            {/* Pagos */}

      <Section title="Historial de Pagos">

        <div className="overflow-auto">

          <table className="w-full">

            <thead>

              <tr className="border-b text-left text-sm text-muted-foreground">

                <th className="pb-4">Fecha</th>

                <th className="pb-4">Período</th>

                <th className="pb-4 text-right">Monto</th>

                <th className="pb-4">Método</th>

                <th className="pb-4">Referencia</th>

                <th className="pb-4">Estado</th>

                <th className="pb-4 text-center">Comprobante</th>

              </tr>

            </thead>

            <tbody>

              {dashboard?.payouts?.length ? (

                    dashboard.payouts.map((payment:any)=>(

                    <tr
                    key={payment.id}
                    className="border-b border-white/5 hover:bg-white/5"
                    >

                    <td className="py-4">

                    {new Date(payment.createdAt)
                    .toLocaleDateString("es-CL")}

                    </td>

                    <td>

                    {new Date(payment.createdAt)
                    .toLocaleDateString("es-CL",{
                    month:"long",
                    year:"numeric"
                    })}

                    </td>

                    <td className="text-right font-semibold text-green-800">

                    {"$"+payment.amount.toLocaleString("es-CL")}

                    </td>

                    <td>

                    Transferencia

                    </td>

                    <td className="font-mono text-sm">

                    {payment.id.slice(0,8).toUpperCase()}

                    </td>

                    <td>

                    <span
                    className={`rounded-full px-3 py-1 text-xs ${
                    payment.status==="approved"
                    ? "bg-green-500/15 text-green-800 border border-green-500/30"
                    : payment.status==="pending"
                    ? "bg-yellow-500/15 text-yellow-800 border border-yellow-500/30"
                    : "bg-red-500/15 text-red-800 border border-red-500/30"
                    }`}
                    >

                    {payment.status==="approved"
                    ? "Pagado"
                    : payment.status==="pending"
                    ? "Pendiente"
                    : payment.status==="rejected"
                    ? "Rechazado"
                    : payment.status}

                    </span>

                    </td>

                    <td className="text-center">

                    <button
                        onClick={()=>{
                        setSelectedPayout(payment)
                        }}
                        className="rounded-lg border px-3 py-2 text-sm hover:bg-white/5"
                        >

                        Ver

                        </button>

                    </td>

                    </tr>

                    ))

                    ) : (

                    <tr>

                    <td
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                    >

                    Sin solicitudes de pago

                    </td>

                    </tr>

                    )}

            </tbody>

          </table>

        </div>

      </Section>

      {buyerModalOpen && (

        <div className="fixed inset-0 z-50 bg-black/70 text-white flex items-center justify-center p-6">

          <div className="w-full max-w-3xl rounded-xl border bg-[#FAF9F5] text-[#002314] shadow-2xl">

            <div className="flex items-center justify-between border-b px-6 py-4">

              <h2 className="text-xl font-semibold">

                Detalle del Comprador

              </h2>

              <button
                onClick={() => setBuyerModalOpen(false)}
                className="text-muted-foreground hover:text-[#002314]"
              >

                ✕

              </button>

            </div>

            <div className="grid md:grid-cols-2 gap-6 p-6">

              <Info
                label="Nombre"
                value={selectedSale?.buyerName ?? "-"}
                />

                <Info
                label="Email"
                value={selectedSale?.buyerEmail ?? "-"}
                />

                <Info
                label="Teléfono"
                value={selectedSale?.buyerPhone ?? "-"}
                />

                <Info
                label="Sorteo"
                value={selectedSale?.raffleTitle ?? "-"}
                />

                <Info
                label="Cantidad Tickets"
                value={
                selectedSale?.quantity
                ? `${selectedSale.quantity} ticket${selectedSale.quantity > 1 ? "s" : ""}`
                : "-"
                }
                />

                <Info
                label="Compra"
                value={`$${Number(
                selectedSale?.total ?? 0
                ).toLocaleString("es-CL")}`}
                />

                <Info
                label="Comisión"
                value={`$${Number(
                selectedSale?.commission ?? 0
                ).toLocaleString("es-CL")}`}
                />

                <Info
                label="Order ID"
                value={
                    selectedSale?.id
                    ? selectedSale.id.substring(0, 8).toUpperCase()
                    : "-"
                }
                />

                <Info
                label="Payment ID"
                value={
                selectedSale?.paymentId
                ? selectedSale.paymentId.substring(0,8).toUpperCase()
                : "-"
                }
                />

                <Info
                label="Fecha Compra"
                value={
                    selectedSale?.createdAt
                    ? new Date(selectedSale.createdAt).toLocaleString("es-CL")
                    : "-"
                }
                />

                <Info
                label="Proveedor"
                value={
                    selectedSale?.paymentProvider?.toUpperCase() ?? "-"
                }
                />

                <Info
                label="Referencia de pago"
                value={
                selectedSale?.paymentReference
                ? selectedSale.paymentReference
                : "-"
                }
                />

                <Info
                label="Payment ID"
                value={
                selectedSale?.paymentId
                ?? "-"
                }
                />

                <Info
                label="Estado"
                value={
                    selectedSale?.paymentStatus === "approved" ||
                    selectedSale?.paymentStatus === "paid"
                    ? "Pagado"
                    : selectedSale?.paymentStatus === "pending"
                    ? "Pendiente"
                    : selectedSale?.paymentStatus === "failed"
                    ? "Fallido"
                    : selectedSale?.paymentStatus ?? "-"
                }
                />

                <Info
                label="Código Comercial"
                value={dashboard?.affiliate?.code ?? "-"}
                />

            </div>

          </div>

        </div>

         )}

         {profileModalOpen && (

          <div className="fixed inset-0 z-50 bg-black/70 text-white flex items-center justify-center p-6">

            <div className="w-full max-w-3xl rounded-xl border bg-[#FAF9F5] text-[#002314] shadow-2xl">

              <div className="flex items-center justify-between border-b px-6 py-4">

                <h2 className="text-xl font-semibold">
                  👤 Perfil del Afiliado
                </h2>

                <button
                  onClick={() => setProfileModalOpen(false)}
                  className="text-muted-foreground hover:text-[#002314]"
                >
                  ✕
                </button>

              </div>

              <div className="grid md:grid-cols-2 gap-6 p-6">

                <Info
                  label="Tipo de Perfil"
                  value={
                    dashboard?.partnerProfile?.affiliate_type === "company"
                      ? "Empresa"
                      : "Persona Natural"
                  }
                />

                <Info
                  label="Nombre"
                  value={dashboard?.partnerProfile?.first_name ?? "-"}
                />

                <Info
                  label="Apellido"
                  value={dashboard?.partnerProfile?.last_name ?? "-"}
                />

                <Info
                  label="RUT"
                  value={dashboard?.partnerProfile?.rut ?? "-"}
                />

                <Info
                  label="Teléfono"
                  value={dashboard?.partnerProfile?.phone ?? "-"}
                />

                <Info
                  label="Banco"
                  value={dashboard?.partnerProfile?.bank_name ?? "-"}
                />

                <Info
                  label="Tipo de Cuenta"
                  value={dashboard?.partnerProfile?.account_type ?? "-"}
                />

                <Info
                  label="Número de Cuenta"
                  value={dashboard?.partnerProfile?.account_number ?? "-"}
                />

                <Info
                  label="Titular de la Cuenta"
                  value={dashboard?.partnerProfile?.account_holder ?? "-"}
                />

                {dashboard?.partnerProfile?.affiliate_type === "company" && (
                  <>
                    <Info
                      label="Razón Social"
                      value={dashboard?.partnerProfile?.company_name ?? "-"}
                    />

                    <Info
                      label="RUT Empresa"
                      value={dashboard?.partnerProfile?.company_rut ?? "-"}
                    />

                    <Info
                      label="Giro"
                      value={dashboard?.partnerProfile?.company_business ?? "-"}
                    />

                    <Info
                      label="Representante Legal"
                      value={dashboard?.partnerProfile?.legal_representative ?? "-"}
                    />

                    <Info
                      label="Correo Empresa"
                      value={dashboard?.partnerProfile?.company_email ?? "-"}
                    />
                  </>
                )}

              </div>

            </div>

          </div>

        )}

      {selectedPayout && (

        <div className="fixed inset-0 z-50 bg-black/70 text-white flex items-center justify-center p-6">

          <div className="w-full max-w-xl rounded-xl border bg-[#FAF9F5] text-[#002314] shadow-2xl">

            <div className="flex items-center justify-between border-b px-6 py-4">

              <h2 className="text-xl font-semibold">

                Detalle del Pago

              </h2>

              <button
                onClick={() => setSelectedPayout(null)}
                className="text-muted-foreground hover:text-[#002314]"
              >

                ✕

              </button>

            </div>

            <div className="grid md:grid-cols-2 gap-6 p-6">

              <Info
                label="Solicitud"
                value={selectedPayout.id.substring(0,8).toUpperCase()}
                />

              <Info
                label="Monto"
                value={`$${selectedPayout.amount.toLocaleString("es-CL")}`}
              />

              <Info
                    label="Estado"
                    value={
                    selectedPayout.status==="approved"
                    ? "Pagado"
                    : selectedPayout.status==="pending"
                    ? "Pendiente"
                    : selectedPayout.status==="rejected"
                    ? "Rechazado"
                    : selectedPayout.status
                    }
                    />

              <Info
                label="Solicitado"
                value={new Date(selectedPayout.createdAt).toLocaleString("es-CL")}
              />

              <Info
                label="Procesado por"
                value={selectedPayout.processedBy ?? "-"}
              />

              <Info
                label="Fecha proceso"
                value={
                  selectedPayout.processedAt
                    ? new Date(selectedPayout.processedAt).toLocaleString("es-CL")
                    : "-"
                }
              />

              <Info
                label="Motivo rechazo"
                value={selectedPayout.rejectionReason ?? "-"}
              />

            </div>

          </div>

        </div>

      )}

    </div>
  );
}

function Card({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border p-5 hover:border-white/30 transition-colors">

      <div className="flex items-start justify-between">

        <div>

          <div className="text-xs uppercase tracking-wide text-muted-foreground">

            {title}

          </div>

          <div className="text-3xl font-bold mt-3">

            {value}

          </div>

        </div>

        <div className="text-muted-foreground">

          {icon}

        </div>

      </div>

      <div className="mt-4 h-1 rounded-full bg-white/10 overflow-hidden">

        <div className="h-full w-0 bg-green-500 rounded-full" />

      </div>

    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border overflow-hidden">

      <div className="border-b px-6 py-4">

        <h2 className="font-semibold text-lg">
          {title}
        </h2>

      </div>

      <div className="p-6">

        {children}

      </div>

    </div>
  );
}

function EmptyTable({
  columns,
}: {
  columns: string[];
}) {
  return (
    <div className="overflow-auto">

      <table className="w-full">

        <thead>

          <tr>

            {columns.map((column) => (
              <th
                key={column}
                className="text-left text-sm font-medium text-muted-foreground pb-4"
              >
                {column}
              </th>
            ))}

          </tr>

        </thead>

        <tbody>

          <tr>

            <td
              colSpan={columns.length}
              className="py-10 text-center text-muted-foreground"
            >
              Sin información disponible
            </td>

          </tr>

        </tbody>

      </table>

    </div>
  );
}

function Info({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (

    <div>

      <div className="text-sm text-muted-foreground">

        {label}

      </div>

      <div className="font-medium mt-1 break-all">

        {value}

      </div>

    </div>

  );
}
