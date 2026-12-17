import { ClockWidget } from './ClockWidget'
import { FocusWidget } from './FocusWidget'
import { MediaWidget } from './MediaWidget'
import { QuickControlsWidget } from './QuickControlsWidget'
import { SystemHealthWidget } from './SystemHealthWidget'
import { TasksWidget } from './TasksWidget'

export function Dashboard() {
  return (
    <div className="dashboard">
      <ClockWidget />
      <MediaWidget />
      <QuickControlsWidget />
      <SystemHealthWidget />
      <FocusWidget />
      <TasksWidget />
    </div>
  )
}
