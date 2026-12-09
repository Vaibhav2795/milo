import type { FC } from "react"
import type { ChatPart, Draft, WebChatMessage } from "../../types/chat"

/**
 * A next step offered under Milo's latest reply. `send` asks straight away;
 * the prompts used for that are ones Milo answers without the AI. Anything
 * that would save something fills the box instead, so it can be changed first.
 */
export type NextStep =
  | { label: string; prompt: string; send: boolean }
  | { label: string; openTransaction: string }

const ask = (label: string, prompt: string): NextStep => ({ label, prompt, send: true })
const fill = (label: string, prompt: string): NextStep => ({ label, prompt, send: false })

const MONTH = ask("How's my month?", "How's my month going?")
const BUDGETS = ask("Show budgets", "Show my budgets")
const GOALS = ask("Show goals", "Show my goals")
const TRANSACTIONS = ask("Recent spending", "Show my transactions")
const INSIGHTS = ask("Any insights?", "Show insights")

const MAX_STEPS = 3

/** What to offer after this reply, from what it showed. Nothing while a card still waits. */
export function nextSteps(message: WebChatMessage): NextStep[] {
  if (message.role !== "ASSISTANT") return []
  const steps: NextStep[] = []
  for (const part of message.parts ?? []) {
    const found = forPart(part)
    if (found === null) return []
    steps.push(...found)
  }
  const seen = new Set<string>()
  return steps.filter((step) => !seen.has(step.label) && seen.add(step.label)).slice(0, MAX_STEPS)
}

/** Null means "the reply wants an answer on its card first": offer nothing. */
function forPart(part: ChatPart): NextStep[] | null {
  switch (part.type) {
    case "drafts":
      if (part.drafts.some((draft) => draft.status === "PROPOSED")) return null
      return afterDrafts(part.drafts)
    case "summary":
      return [BUDGETS, TRANSACTIONS, INSIGHTS]
    case "transactions":
      return [MONTH, BUDGETS]
    case "budgets": {
      const over = [...part.items].sort((a, b) => b.percentage - a.percentage).find((item) => item.percentage >= 80)
      if (part.items.length === 0) return [fill("Set a budget", "Set my food budget to 10000"), MONTH]
      return over
        ? [fill(`Raise ${over.category} budget`, `Set my ${over.category} budget to `), MONTH]
        : [MONTH, INSIGHTS]
    }
    case "goals": {
      const active = part.items.find((item) => item.status === "ACTIVE")
      if (!active) return [fill("Create a goal", "Save 50000 for a trip by June")]
      return [fill(`Add to ${active.name}`, `Add 1000 to my ${active.name} goal`), fill("New goal", "Save 50000 for a trip by June")]
    }
    case "recurring":
      return part.items.length === 0 ? [fill("Add a subscription", "Netflix 649 every month")] : [MONTH]
    case "rules":
      return [TRANSACTIONS]
    case "insights":
      return [BUDGETS, MONTH]
    case "image":
      return []
  }
}

function afterDrafts(drafts: Draft[]): NextStep[] {
  const confirmed = drafts.filter((draft) => draft.status === "CONFIRMED")
  if (confirmed.length === 0) return []
  const kinds = new Set(confirmed.map((draft) => draft.kind))
  const only = confirmed.length === 1 ? confirmed[0]! : null
  const steps: NextStep[] = []
  if (only?.kind === "CREATE_TRANSACTION" && only.transactionId) {
    steps.push({ label: "Edit details", openTransaction: only.transactionId })
  }
  if (kinds.has("CREATE_TRANSACTION") || kinds.has("UPDATE_TRANSACTION") || kinds.has("DELETE_TRANSACTION")) steps.push(MONTH)
  if (kinds.has("SET_BUDGET") || kinds.has("DELETE_BUDGET")) steps.push(BUDGETS)
  if (kinds.has("CREATE_GOAL") || kinds.has("ADD_SAVING") || kinds.has("UPDATE_GOAL")) steps.push(GOALS)
  if (kinds.has("CREATE_RECURRING") || kinds.has("UPDATE_RECURRING")) steps.push(ask("Show subscriptions", "Show my subscriptions"))
  return steps
}

export const NextSteps: FC<{ steps: NextStep[]; disabled: boolean; onPick: (step: NextStep) => void }> = ({ steps, disabled, onPick }) => {
  if (steps.length === 0) return null
  return (
    <div className="next-steps flex flex-wrap gap-2" role="group" aria-label="Suggested next steps">
      {steps.map((step) => (
        <button
          key={step.label}
          type="button"
          disabled={disabled}
          onClick={() => onPick(step)}
          className="chip rounded-full px-3 py-1.5 font-semibold disabled:opacity-60"
          style={{ fontSize: "var(--text-ui)" }}
        >
          {step.label}
        </button>
      ))}
    </div>
  )
}
