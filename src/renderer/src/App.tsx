import { useEffect } from 'react'
import { AppLayout } from './layout/AppLayout'
import { subscribeToSystem } from './store/system'

export function App() {
  useEffect(subscribeToSystem, [])
  return <AppLayout />
}
