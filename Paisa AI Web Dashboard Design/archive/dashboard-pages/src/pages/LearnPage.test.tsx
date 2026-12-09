import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { MemoryRouter } from "react-router-dom"
import App from "../App"
import Sidebar from "../components/Sidebar"
import { learnArticles } from "../data/learnArticles"
import { pageFromPathname, pagePath } from "../lib/routes"

afterEach(() => cleanup())

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe("Learn", () => {
  it("renders the learn route and every guide", () => {
    renderAt(pagePath.learn)
    expect(screen.getByText("Practical guides to help you get more out of Milo.")).toBeTruthy()
    for (const article of learnArticles) {
      expect(screen.getByRole("heading", { name: article.title })).toBeTruthy()
      expect(screen.getByText(article.description)).toBeTruthy()
    }
    expect(screen.getAllByText("2 min")).toHaveLength(learnArticles.length)
  })

  it("opens an article from Read more", async () => {
    renderAt(pagePath.learn)
    const links = screen.getAllByRole("link", { name: "Read more →" })
    await userEvent.click(links[0]!)
    const first = learnArticles[0]!
    const firstParagraph = first.body.find((block) => block.type === "p")
    expect(firstParagraph && "text" in firstParagraph && screen.getByText(firstParagraph.text)).toBeTruthy()
    expect(screen.queryByText(/coming soon/i)).toBeNull()
    expect(screen.getByRole("link", { name: "← Back to Learn" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: learnArticles[0]!.title })).toBeTruthy()
  })

  it("keeps Learn active on the library and an article", () => {
    const onNavigate = vi.fn()
    const { rerender } = render(<Sidebar activePage="learn" onNavigate={onNavigate} />)
    expect(screen.getByRole("button", { name: "Learn" }).getAttribute("aria-current")).toBe("page")
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-current")).toBe("page")
    rerender(<Sidebar activePage="transactions" onNavigate={onNavigate} />)
    expect(screen.getByRole("button", { name: "Learn" }).getAttribute("aria-current")).toBeNull()
    expect(pageFromPathname("/learn")).toBe("learn")
    expect(pageFromPathname("/learn/logging-an-expense")).toBe("learn")
    expect(pagePath.overview).toBe("/")
    expect(pagePath.transactions).toBe("/transactions")
    expect(pagePath.budgets).toBe("/budgets")
    expect(pagePath.goals).toBe("/goals")
    expect(pagePath.insights).toBe("/insights")
    expect(pagePath.recurring).toBe("/recurring")
  })

  it("has real content in every guide", () => {
    for (const article of learnArticles) {
      expect(article.body.length).toBeGreaterThan(1)
      expect(JSON.stringify(article.body)).not.toMatch(/coming soon|Paisa/i)
    }
  })
})
