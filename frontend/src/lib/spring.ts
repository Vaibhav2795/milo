/**
 * Small closed-form spring, in Apple's terms: `response` (seconds, how fast it
 * gets there) and `damping` (1 = no overshoot, < 1 = bounce). Animates from
 * wherever the value is now and accepts the gesture's velocity, so a drag can
 * hand off into motion without a seam.
 */
export type SpringOptions = {
  from: number
  to: number
  /** Initial velocity, in units per second (e.g. px/s from a drag). */
  velocity?: number
  response?: number
  damping?: number
  onUpdate: (value: number) => void
  onComplete?: () => void
}

export function spring({
  from,
  to,
  velocity = 0,
  response = 0.35,
  damping = 1,
  onUpdate,
  onComplete,
}: SpringOptions): () => void {
  const omega = (2 * Math.PI) / response
  const zeta = damping
  const delta = from - to
  const scale = Math.max(Math.abs(delta), 1)
  let frame = 0
  let last: number | null = null
  let elapsed = 0

  function position(t: number): number {
    if (zeta >= 1) {
      // Critically damped.
      return to + (delta + (velocity + omega * delta) * t) * Math.exp(-omega * t)
    }
    const omegaD = omega * Math.sqrt(1 - zeta * zeta)
    const envelope = Math.exp(-zeta * omega * t)
    return (
      to +
      envelope *
        (delta * Math.cos(omegaD * t) +
          ((velocity + zeta * omega * delta) / omegaD) * Math.sin(omegaD * t))
    )
  }

  function tick(now: number) {
    // Time moves at most one frame (~1/30 s) per frame: if the page stalls
    // (a sheet rendering its contents), the motion waits instead of jumping ahead.
    if (last !== null) elapsed += Math.min(now - last, 34)
    last = now
    const t = elapsed / 1000
    const value = position(t)
    const envelope = Math.exp(-zeta * omega * t) * (scale + Math.abs(velocity) / omega)
    if (envelope < scale * 0.001 + 0.05) {
      onUpdate(to)
      onComplete?.()
      return
    }
    onUpdate(value)
    frame = requestAnimationFrame(tick)
  }

  // The first position lands now, before the browser paints: no frame of the old state.
  onUpdate(from)
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}

/** Where a flick would come to rest (Apple's scroll-deceleration projection). */
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate)
}

/** Progressive resistance past a boundary. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot))
}

/** True when animation should run: a real browser that hasn't asked for reduced motion. */
export function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  if (typeof requestAnimationFrame !== "function") return false
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function isCompactViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  return window.matchMedia("(max-width: 639px)").matches
}
