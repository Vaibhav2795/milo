# Understanding eval

Milo makes one LLM call per message that isn't a quick entry or a command: it
turns the message into a typed action (add a transaction, edit a budget, ask a
question…). This eval sends labelled messages through that same call and
reports:

- **Tool-call accuracy**: the right action was picked (`kind` + `about`).
- **Accuracy**: the right action *and* every expected argument (amount, type,
  name, date, category, question topic).
- **Latency**: p50, p95 and max per call.
- **Cost**: tokens the provider reported, priced with the same table as the
  admin page (`src/modules/usage/ai-prices.ts`), per run and per call.

```sh
npm run eval                        # all cases, once
npm run eval -- --repeat 3          # each case 3 times, for steadier latency
npm run eval -- --case add-hindi    # one case (repeat --case for more)
npm run eval -- --min 0.9           # exit 1 below 90% accuracy
```

It uses `AI_PROVIDER` and its key from `.env`, like the server. Reports land in
`evals/results/` (git-ignored) as JSON and Markdown, failures listed field by
field.

**Adding a case:** when a real message is misread, add it to `cases.ts` with
the action it should have become. Check the fields that matter and leave out
ones a reasonable answer could fill either way. Today is fixed at 2026-12-09,
so relative dates score the same on any day.
