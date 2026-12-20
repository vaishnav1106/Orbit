import { Component,StrictMode,type ReactNode } from 'react'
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

class Recovery extends Component<{children:ReactNode}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){void window.orbit.release('renderError').catch(()=>{})}
  render(){
    if(!this.state.failed)return this.props.children
    return <main className="suite p-6" role="alert">
      <h1>ORBIT could not display the workspace</h1>
      <p>Restart normally or load the default appearance and layout. Unsaved edits may be lost.</p>
      <div className="suite-tools">{(['restart','recover','logs'] as const).map((tool,i)=>
        <button key={tool} className="secondary-button" onClick={()=>void window.orbit.release(tool)}>
          {['Restart','Start recovery','Open diagnostic logs'][i]}
        </button>)}</div>
    </main>
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Recovery><App /></Recovery>
  </StrictMode>
)
