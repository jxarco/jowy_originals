import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { DashboardFallback } from '@/components/dashboard/DashboardSkeleton'
import { AcMessagesPage } from '@/pages/AcMessagesPage'
import { PackerPage } from '@/pages/PackerPage'
import { DataPage } from '@/pages/DataPage'
import { HistoryPage } from '@/pages/HistoryPage'
import { HomePage } from '@/pages/HomePage'
import { ManualPage } from '@/pages/ManualPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PlatformPage } from '@/pages/PlatformPage'
import { ProductPage } from '@/pages/ProductPage'
import { ProductsPage } from '@/pages/ProductsPage'
import { ReleasesPage } from '@/pages/ReleasesPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { ToolPage } from '@/pages/ToolPage'
import { TransportPage } from '@/pages/TransportPage'
import { WebOrdersPage } from '@/pages/WebOrdersPage'
import { WebTrackingPage } from '@/pages/WebTrackingPage'
import { ALL_TOOLS, TOOL_PAGES } from '@/lib/tools'

// El Dashboard (con Recharts) se carga aparte: el resto de la app no lo descarga hasta que se abre
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="dashboard" element={<Suspense fallback={<DashboardFallback />}><DashboardPage /></Suspense>} />
          <Route path="historial" element={<HistoryPage />} />
          <Route path="productos" element={<ProductsPage />} />
          <Route path="productos/:sku" element={<ProductPage />} />
          <Route path="manual" element={<ManualPage />} />
          <Route path="manual/:guide" element={<ManualPage />} />
          <Route path="plataformas/:id" element={<PlatformPage />} />
          <Route path="otros/transporte" element={<TransportPage />} />
          <Route path="otros/respuestas" element={<AcMessagesPage />} />
          <Route path="otros/packer-seur" element={<PackerPage />} />
          <Route path="web/pedidos" element={<WebOrdersPage />} />
          <Route path="web/seguimiento" element={<WebTrackingPage />} />
          {ALL_TOOLS.filter((t) => !t.path.startsWith('/plataformas/') && !TOOL_PAGES.includes(t.path)).map((t) => (
            <Route key={t.path} path={t.path} element={<ToolPage />} />
          ))}
          <Route path="novedades" element={<ReleasesPage />} />
          <Route path="ajustes" element={<SettingsPage />} />
          <Route path="datos" element={<DataPage />} />
          <Route path="datos/:tab" element={<DataPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
