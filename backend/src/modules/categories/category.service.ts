import { CategoryRepository } from "./category.repository.js"

export class CategoryService {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async getCategoryById(id: string) {
    return this.categoryRepository.findById(id)
  }

  async getCategoryBySlug(slug: string) {
    return this.categoryRepository.findBySlug(slug)
  }

  async getCategories() {
    return this.categoryRepository.findAll()
  }
}
