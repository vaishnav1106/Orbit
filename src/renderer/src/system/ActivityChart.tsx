import { useId } from 'react'
import type { Sample } from '../../../shared/system'
import { rate } from './format'

type Metric = 'cpu' | 'memory' | 'down' | 'up'
interface ChartProps {
  history: Sample[]
  metric: 'cpu' | 'memory' | 'network'
}

function segments(history: Sample[], metric: Metric, ceiling: number) {
  const end = history.at(-1)?.at ?? 0
  const lines: string[][] = []
  let previous = 0
  for (const sample of history) {
    const value = sample[metric]
    if (value == null) {
      previous = 0
      continue
    }
    // Gaps after a disconnect or minimization are not measurements.
    if (!previous || sample.at - previous > 5500) lines.push([])
    const x = 600 - (end - sample.at) / 100
    const y = 100 - Math.min(100, value / ceiling * 100)
    lines[lines.length - 1].push(`${x.toFixed(1)},${y.toFixed(1)}`)
    previous = sample.at
  }
  return lines
}

export function ActivityChart({ history, metric }: ChartProps) {
  const id = useId()
  const network = metric === 'network'
  const keys: Metric[] = network ? ['down', 'up'] : [metric]
  const peak = Math.max(0, ...history.flatMap((point) => [point.down ?? 0, point.up ?? 0]))
  const max = network ? Math.max(1, peak * 1.1) : 100
  const curves = keys.map((key) => ({ key, lines: segments(history, key, max) }))
  const pending = !curves.some(({ lines }) => lines.length)

  return (
    <figure className="activity-chart" aria-label={`${metric.toUpperCase()} activity over the last 60 seconds`}>
      <div className="chart-plot">
        <span className="chart-peak">{network ? peak > 0 && rate(max) : '100%'}</span>
        <svg viewBox="0 -2 600 104" preserveAspectRatio="none" aria-hidden="true">
          {curves.map(({ key, lines }) => (
            <g key={key} className={`series-${key}`}>
              <defs>
                <linearGradient id={id + key} x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".22" />
                  <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
                </linearGradient>
              </defs>
              {lines.map((points) => {
                const first = points[0].split(',')[0]
                const last = points[points.length - 1].split(',')[0]
                const path = 'M' + points.join(' L')
                return (
                  <g key={first}>
                    <path d={`${path} L${last},100 H${first}Z`} fill={`url(#${id + key})`} />
                    <path d={path + ' l0.01,0'} fill="none" stroke="currentColor" strokeWidth="2"
                      strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </g>
                )
              })}
            </g>
          ))}
        </svg>
        {pending && <span className="absolute inset-0 grid place-items-center text-xs text-secondary">Waiting for samples</span>}
      </div>
      <figcaption className="mt-1 flex justify-between text-xs text-muted">
        <span>60s ago</span><span>30s</span><span>Now</span>
      </figcaption>
    </figure>
  )
}
