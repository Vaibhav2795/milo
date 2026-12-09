type Listener = (prompt: string) => void

const listeners = new Set<Listener>()

/** Send a message to Milo from outside the chat (the top bar's month glance). */
export function askMilo(prompt: string): void {
  listeners.forEach((listener) => listener(prompt))
}

export function subscribeAsk(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
