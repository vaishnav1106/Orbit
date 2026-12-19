import { ClockWidget } from './ClockWidget'
import { FocusWidget } from './FocusWidget'
import { MediaWidget } from './MediaWidget'
import { QuickControlsWidget } from './QuickControlsWidget'
import { SystemHealthWidget } from './SystemHealthWidget'
import { TasksWidget } from './TasksWidget'

export function Dashboard({ openMusic }: { openMusic: () => void }) {
  return (
    <div className="dashboard">
      <ClockWidget />
      <MediaWidget openMusic={openMusic} />
      <QuickControlsWidget />
      <SystemHealthWidget />
      <FocusWidget />
      <TasksWidget />
    </div>
  )
}
