import type { FC } from "react"

/**
 * The coloured part of a progress bar. It slides in from the left with a
 * transform (cheap to animate) instead of changing width, and the track's
 * rounded overflow clips it, so the rounded end never distorts.
 * Put it inside a track with `overflow-hidden rounded-full`.
 */
const ProgressFill: FC<{ percent: number; color: string; className?: string }> = ({
  percent,
  color,
  className = "",
}) => {
  const clamped = Math.min(Math.max(Number.isFinite(percent) ? percent : 0, 0), 100)
  return (
    <div
      className={`progress-fill h-full w-full rounded-full ${className}`}
      style={{ transform: `translateX(${clamped - 100}%)`, background: color }}
    />
  )
}

export default ProgressFill
