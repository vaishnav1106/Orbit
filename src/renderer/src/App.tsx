import { useEffect } from 'react'
import { AppLayout } from './layout/AppLayout'
import { subscribeToSystem } from './store/system'
import { subscribeToWorkspace } from './store/tasks'
import { startMedia } from './media/store'

export function App() {
  useEffect(subscribeToSystem, [])
  useEffect(subscribeToWorkspace, [])
  useEffect(startMedia, [])
  return <AppLayout />
}
