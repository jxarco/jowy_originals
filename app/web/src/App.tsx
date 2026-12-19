import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PlatformPage } from '@/pages/PlatformPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { ToolPage } from '@/pages/ToolPage'
import { ALL_TOOLS } from '@/lib/tools'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="plataformas/:id" element={<PlatformPage />} />
          {ALL_TOOLS.filter((t) => !t.path.startsWith('/plataformas/')).map((t) => (
            <Route key={t.path} path={t.path} element={<ToolPage />} />
          ))}
          <Route path="ajustes" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
