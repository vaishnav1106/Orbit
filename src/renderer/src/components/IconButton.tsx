import type { ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'

type IconButtonProps = Omit<ComponentProps<'button'>, 'children'> & {
  icon: LucideIcon
  label: string
  size?: number
}

export function IconButton({ icon: Icon, label, size = 18, className = '', ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      className={`icon-button ${className}`}
      title={label}
      aria-label={label}
      {...props}
    >
      <Icon size={size} aria-hidden="true" />
    </button>
  )
}
