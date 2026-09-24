export class BudgetConflictError extends Error {
  readonly statusCode = 409

  constructor() {
    super("A budget already exists for this category and period")
    this.name = "BudgetConflictError"
  }
}

export class BudgetCategoryNotFoundError extends Error {
  readonly statusCode = 404

  constructor() {
    super("Category not found")
    this.name = "BudgetCategoryNotFoundError"
  }
}
