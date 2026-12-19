import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { useAppStore } from './store/app'
import { loadWorkspace } from './store/tasks'
import { startLocal } from './media/player'
import { startCenter } from './media/center'

void useAppStore.getState().loadVersion()
void loadWorkspace()
startLocal()
startCenter()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
