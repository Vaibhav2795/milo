import type { AIService } from "./ai.service.js"
import type { FinancialIntentResult } from "./ai.types.js"

export class AIParser {
  constructor(private readonly aiService: AIService | null) {}

  get enabled(): boolean {
    return this.aiService !== null
  }

  async parse(text: string): Promise<FinancialIntentResult> {
    if (!this.aiService) {
      return { intent: "UNKNOWN" }
    }

    try {
      return await this.aiService.parseFinancialIntent(text)
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI parse failed"
      console.error(message)
      return { intent: "UNKNOWN" }
    }
  }
}
