import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { AcMessagesPage } from '@/pages/AcMessagesPage'
import { DataPage } from '@/pages/DataPage'
import { HomePage } from '@/pages/HomePage'
import { ManualPage } from '@/pages/ManualPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PlatformPage } from '@/pages/PlatformPage'
import { ProductPage } from '@/pages/ProductPage'
import { ProductsPage } from '@/pages/ProductsPage'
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
          <Route path="dashboard" element={<Suspense><DashboardPage /></Suspense>} />
          <Route path="productos" element={<ProductsPage />} />
          <Route path="productos/:sku" element={<ProductPage />} />
          <Route path="manual" element={<ManualPage />} />
          <Route path="manual/:guide" element={<ManualPage />} />
          <Route path="plataformas/:id" element={<PlatformPage />} />
          <Route path="otros/transporte" element={<TransportPage />} />
          <Route path="otros/respuestas" element={<AcMessagesPage />} />
          {/* Antes se llamaba Mensajes AC */}
          <Route path="otros/mensajes-ac" element={<Navigate to="/otros/respuestas" replace />} />
          <Route path="web/pedidos" element={<WebOrdersPage />} />
          <Route path="web/seguimiento" element={<WebTrackingPage />} />
          {ALL_TOOLS.filter((t) => !t.path.startsWith('/plataformas/') && !TOOL_PAGES.includes(t.path)).map((t) => (
            <Route key={t.path} path={t.path} element={<ToolPage />} />
          ))}
          <Route path="ajustes" element={<SettingsPage />} />
          <Route path="ajustes/datos" element={<DataPage />} />
          <Route path="ajustes/datos/:tab" element={<DataPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
