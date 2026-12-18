import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { useAppStore } from './store/app'
import { loadWorkspace } from './store/tasks'
import './styles.css'

void useAppStore.getState().loadVersion()
void loadWorkspace()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
