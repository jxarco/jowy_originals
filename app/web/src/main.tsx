import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from '@/lib/theme'
import { WorkspaceProvider } from '@/lib/workspace'
import { TooltipProvider } from '@/components/ui/tooltip'
import App from './App.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <TooltipProvider>
        <WorkspaceProvider>
          <App />
        </WorkspaceProvider>
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
)
