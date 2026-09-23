export interface AICompletionRequest {
  system: string
  user: string
}

export interface AIProvider {
  readonly name: string
  complete(request: AICompletionRequest): Promise<string>
}
