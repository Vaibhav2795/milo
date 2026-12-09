import { useState, type FC } from "react"
import { clearWebChat } from "../../api/chat"
import { ApiError } from "../../lib/apiClient"

type State = "idle" | "confirming" | "clearing" | "done"

/** Empties the chat. Asks once first, since messages can't be brought back. */
export const ClearChat: FC = () => {
  const [state, setState] = useState<State>("idle")
  const [error, setError] = useState<string | null>(null)

  async function clear() {
    setState("clearing")
    setError(null)
    try {
      await clearWebChat()
      setState("done")
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Couldn't clear the chat. Try again.")
      setState("confirming")
    }
  }

  return (
    <section
      className="settings-card"
      aria-labelledby="clear-chat-title"
    >
      <h2
        id="clear-chat-title"
        className="font-bold text-foreground mb-1"
        style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
      >
        Chat history
      </h2>
      <p className="text-sm text-muted">
        Clearing removes the messages in your chat with Milo. Your transactions, budgets, goals and everything else Milo
        saved stay as they are.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3" role="status" aria-live="polite">
        {state === "done" && <p className="text-sm font-semibold" style={{ color: "var(--color-income)" }}>Chat cleared.</p>}
        {state === "idle" && (
          <button type="button" onClick={() => setState("confirming")} className="btn-ghost rounded-xl px-4 py-2 text-sm font-semibold" style={{ border: "1px solid var(--color-border)" }}>
            Clear chat
          </button>
        )}
        {(state === "confirming" || state === "clearing") && (
          <>
            <p className="text-sm text-foreground font-medium">Delete all messages? This can't be undone.</p>
            <button
              type="button"
              onClick={() => setState("idle")}
              disabled={state === "clearing"}
              className="btn-ghost rounded-xl px-3.5 py-2 text-sm font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void clear()}
              disabled={state === "clearing"}
              className="btn-danger rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {state === "clearing" ? "Clearing…" : "Clear messages"}
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger mt-2">
          {error}
        </p>
      )}
    </section>
  )
}
