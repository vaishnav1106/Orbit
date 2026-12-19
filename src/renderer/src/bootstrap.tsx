import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { useAppStore } from './store/app'
import { loadWorkspace } from './store/tasks'
import { startLocal } from './media/player'
import { startCenter } from './media/center'
import { startHistory } from './media/history'
import { startFocusMedia } from './media/FocusMedia'
import { startAssistant } from './assistant/store'

import { bindVoice } from './assistant/voice'

bindVoice()
void useAppStore.getState().loadVersion()
void loadWorkspace()
startLocal()
startCenter()
startHistory()
startFocusMedia()
startAssistant()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
