import { useEffect } from 'react'
import { AppLayout } from './layout/AppLayout'
import { subscribeToSystem } from './store/system'
import { subscribeToWorkspace } from './store/tasks'

export function App() {
  useEffect(subscribeToSystem, [])
  useEffect(subscribeToWorkspace, [])
  return <AppLayout />
}
