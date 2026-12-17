import { useId, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

interface WidgetCardProps {
  title: string
  icon: LucideIcon
  action?: ReactNode
  children: ReactNode
  className?: string
}

export function WidgetCard({ title, icon: Icon, action, children, className = '' }: WidgetCardProps) {
  const id = useId()
  return (
    <section className={`widget ${className}`} aria-labelledby={id}>
      <header className="flex min-h-6 items-center justify-between gap-2">
        <h2 id={id} className="flex items-center gap-2.5 font-semibold">
          <Icon size={18} className="text-accent" aria-hidden="true" />
          {title}
        </h2>
        {action}
      </header>
      {children}
    </section>
  )
}

export function Badge({ label, detail }: { label: string; detail: string }) {
  return (
    <span className="badge" title={detail}>
      {label}
      <span className="sr-only">. {detail}</span>
    </span>
  )
}
