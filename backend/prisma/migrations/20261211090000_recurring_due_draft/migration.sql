-- "Car payment was due today. Did you pay it?": Paid records it, Not paid skips this one.
ALTER TYPE "ChatDraftKind" ADD VALUE 'RECURRING_DUE';
