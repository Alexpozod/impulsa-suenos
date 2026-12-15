"use client"
import FinancialPlanner from "@/app/components/raffles/admin/FinancialPlanner"
import ReportScope from "@/app/components/raffles/admin/ReportScope"
import { raffleAdminFetch } from "@/lib/raffles/admin/raffleAdminFetch"

import Link from "next/link"
import { useState } from "react"

import { useEffect } from "react"
import { supabase } from "@/src/lib/supabase"

const sections = [
  {
    title: "Crear Sorteo",
    description: "Nuevo sorteo",
    icon: "➕",
    href: "/admin/raffles/create"
  },
  {
    title: "Gestionar",
    description: "Administrar",
    icon: "🎟️",
    href: "/admin/raffles/manage"
  },
  {
    title: "Órdenes",
    description: "Compras",
    icon: "🛒",
    href: "/admin/raffles/orders"
  },
  {
    title: "Pagos",
    description: "Payku e historial",
    icon: "💳",
    href: "/admin/raffles/payments"
  },
  {
    title: "Tickets",
    description: "Inventario",
    icon: "🎫",
    href: "/admin/raffles/tickets"
  },
  {
    title: "Resultados",
    description: "Ganadores",
    icon: "🏆",
    href: "/admin/raffles/results"
  },
  {
    title: "Analytics",
    description: "Ventas",
    icon: "📈",
    href: "/admin/raffles/analytics",
    featured: true
  },
  {
    title: "Fraud",
    description: "Seguridad",
    icon: "🚨",
    href: "/admin/raffles/fraud"
  },
  {
    title: "Exports",
    description: "Reportes",
    icon: "📤",
    href: "/admin/raffles/exports"
  },
  {
    title: "Influencers",
    description: "Afiliados",
    icon: "⭐",
    href: "/admin/raffles/affiliates"
  },
  {
    title: "Retiros",
    description: "Pagos",
    icon: "💰",
    href: "/admin/raffles/affiliate-payouts"
  },
  {
    title: "Referidos",
    description: "Programa",
    icon: "🎁",
    href: "/admin/raffles/referrals"
  }
  ,
{
  title: "Promociones",
  description: "Bundles y cupones",
  icon: "🎉",
  href: "/admin/raffles/promotions"
},
{
  title: "Recursos",
  description: "Material Partners",
  icon: "📦",
  href: "/admin/raffles/resources"
}
]

export default function AdminRafflesPage() {

const [raffles,setRaffles]=useState<any[]>([])
const [dashboardData,setDashboardData]=useState<any>(null)

useEffect(() => {

  loadRaffles()

  loadDashboard()

}, [])

async function loadDashboard(scope="sales"){

  try{

    const {
      data:{ session }
    } =
      await supabase.auth.getSession()

    const response =
      await raffleAdminFetch(

        `/api/admin/raffles/analytics?scope=${scope}`,

        {
          headers:{
            Authorization:
              `Bearer ${session?.access_token}`
          }
        }

      )

    const json =
      await response.json()

    setDashboardData(response.ok ? json : {error:true})

  }

  catch(error){

    console.error(error)

  }

}

async function loadRaffles() {

  try {

    const {
      data: { session }
    } =
      await supabase.auth.getSession()

    const response =
      await raffleAdminFetch(

        "/api/admin/raffles/list?page=1&limit=100",

        {
          headers: {

            Authorization:
              `Bearer ${session?.access_token}`

          }
        }
      )

    const json =
      await response.json()

    setRaffles(
      json.raffles || []
    )

  } catch (error) {

    console.error(error)

  }

}

  return (

    <div className="p-8 space-y-8">

      {/* HEADER */}

      <div>

        <h1 className="text-4xl font-bold text-[#002314]">
          🎟️ Sorteos ImpulsaSueños
        </h1>

        <p className="text-[#002314] mt-2">
          Centro de administración del sistema de sorteos
        </p>

      </div>

      {/* QUICK ACCESS */}

      <div
        className="
          grid
          grid-cols-2
          md:grid-cols-3
          xl:grid-cols-4
          2xl:grid-cols-6
          gap-4
        "
      >

        {sections.map(section => (

          <Link
            key={section.href}
            href={section.href}
            className={`
              rounded-2xl
              border
              p-4
              transition-all
              hover:border-blue-500

              ${
                section.featured
                  ? "border-blue-700 bg-blue-100/20"
                  : "border-[#002314]/20 bg-[#EDE8FD]"
              }
            `}
          >

            <div className="text-3xl">
              {section.icon}
            </div>

            <h3
              className="
                mt-3
                text-lg
                font-semibold
                text-[#002314]
              "
            >
              {section.title}
            </h3>

            <p
              className="
                mt-1
                text-xs
                text-[#002314]
              "
            >
              {section.description}
            </p>

          </Link>

        ))}

      </div>

{
dashboardData && (

<div
  className="
    rounded-3xl
    border
    border-[#002314]/20
    bg-[#EDE8FD]
    p-6
  "
>

  <div
    className="
      flex
      items-center
      justify-between
      mb-6
    "
  >

    <div>

      <h2
        className="
          text-2xl
          font-bold
          text-[#002314]
        "
      >
        📊 Dashboard Ejecutivo
      </h2>

      <p
        className="
          text-[#002314]
          mt-2
        "
      >
        Resumen de cobros de Sorteos
      </p>

    </div>

  </div>

  <ReportScope report={dashboardData} change={loadDashboard} />
  <a href="/admin/raffles/recovery" className="inline-block my-3 font-bold underline">Recorrido y carritos</a>
  {!dashboardData.error && <>
  <div
    className="
      grid
      md:grid-cols-2
      xl:grid-cols-4
      gap-4
    "
  >

    <div
      className="
        rounded-2xl
        bg-[#FAF9F5]
        p-5
      "
    >

      <div className="text-[#002314] text-sm">
        Facturación
      </div>

      <div className="text-2xl font-bold mt-2">
        $
        {Number(
          dashboardData.revenue || 0
        ).toLocaleString("es-CL")}
      </div>

    </div>

    <div
      className="
        rounded-2xl
        bg-[#FAF9F5]
        p-5
      "
    >

      <div className="text-[#002314] text-sm">
        Pagos
      </div>

      <div className="text-2xl font-bold mt-2">
        {dashboardData.payments || 0}
      </div>

    </div>

    <div
      className="
        rounded-2xl
        bg-[#FAF9F5]
        p-5
      "
    >

      <div className="text-[#002314] text-sm">
        Tickets comprados
      </div>

      <div className="text-2xl font-bold mt-2">
        {dashboardData.tickets || 0}
      </div>

    </div>

    <div
      className="
        rounded-2xl
        bg-[#FAF9F5]
        p-5
      "
    >

      <div className="text-[#002314] text-sm">
        Aprobación de pagos
      </div>

      <div className="text-2xl font-bold mt-2">
        {Number(
          dashboardData.conversionRate || 0
        ).toFixed(1)}
        %
      </div>

    </div>

  </div>

  <div
    className="
      grid
      md:grid-cols-2
      xl:grid-cols-3
      gap-4
      mt-4
    "
  >

    <div
      className="
        rounded-2xl
        bg-[#FAF9F5]
        p-5
      "
    >

      <div className="text-[#002314] text-sm">
        Vistas de fichas
      </div>

      <div className="text-2xl font-bold mt-2">
        {dashboardData.visits || 0}
      </div>

    </div>

    <div
      className="
        rounded-2xl
        bg-[#FAF9F5]
        p-5
      "
    >

      <div className="text-[#002314] text-sm">
        Promedio por pago
      </div>

      <div className="text-2xl font-bold mt-2">
        $
        {Number(
          dashboardData.avgOrderValue || 0
        ).toLocaleString("es-CL")}
      </div>

    </div>

    <div
      className="
        rounded-2xl
        bg-[#FAF9F5]
        p-5
      "
    >

      <div className="text-[#002314] text-sm">
        Cobrado total / vistas de fichas
      </div>

      <div className="text-2xl font-bold mt-2">
        {dashboardData.revenuePerVisit == null ? "Sin datos" : "$"+Number(dashboardData.revenuePerVisit).toLocaleString("es-CL")}
      </div>

    </div>

  </div>

  </>}
</div>

)
}

      <FinancialPlanner raffles={raffles} />

      {/* SYSTEM CARD */}

      <div
        className="
          rounded-3xl
          border
          border-[#002314]/20
          bg-gradient-to-br
          from-[#EDE8FD]
          to-[#FAF9F5]
          p-6
        "
      >

        <div
          className="
            flex
            items-center
            justify-between
          "
        >

          <div>

            <p
              className="
                text-xs
                uppercase
                tracking-wider
                text-[#002314]
              "
            >
              System
            </p>

            <h2
              className="
                text-2xl
                font-bold
                text-[#002314]
                mt-2
              "
            >
              🛡️ Monitor del Sistema
            </h2>

            <p
              className="
                mt-2
                text-[#002314]
              "
            >
              Estado general de pagos, tickets, webhooks y procesos automáticos.
            </p>

          </div>

          <Link
            href="/admin/raffles/system"
            className="
              px-6
              py-3
              rounded-xl
              bg-white
              text-[#002314]
              font-semibold
              hover:bg-slate-200
              transition
            "
          >
            Abrir Monitor
          </Link>

        </div>

      </div>

    </div>

  )
}