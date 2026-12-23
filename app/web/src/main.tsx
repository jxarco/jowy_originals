import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from '@/lib/theme'
import { DropProvider } from '@/lib/drop'
import { SidePanelProvider } from '@/lib/side-panel'
import { WorkspaceProvider } from '@/lib/workspace'
import { TooltipProvider } from '@/components/ui/tooltip'
import { restoreLastPath } from '@/lib/prefs'
import App from './App.tsx'
import './index.css'

restoreLastPath()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <TooltipProvider>
        <WorkspaceProvider>
          <DropProvider>
            <SidePanelProvider>
              <App />
            </SidePanelProvider>
          </DropProvider>
        </WorkspaceProvider>
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
)
