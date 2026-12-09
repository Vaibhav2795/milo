type Listener = () => void

const listeners = new Set<Listener>()

/** Ask mounted overview, budget, and insight views to refetch from the backend. */
export function refreshFinancialData(): void {
  listeners.forEach((listener) => listener())
}

export function subscribeFinancialRefresh(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
