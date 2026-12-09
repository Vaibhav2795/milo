import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { ScrollStory } from "./ScrollStory"

describe("Scroll story", () => {
  afterEach(cleanup)

  it("tells every step, with its example spelled out for screen readers", () => {
    render(<ScrollStory />)
    for (const title of ["Type it", "Say it your way", "Paste a bank SMS", "Ask anything"]) {
      expect(screen.getByRole("heading", { level: 3, name: title })).toBeTruthy()
    }
    expect(screen.getByText(/you send “450 swiggy” and Milo replies “₹450 added to Swiggy”/)).toBeTruthy()
  })

  it("shows the whole conversation where it can't watch scrolling", () => {
    // jsdom has no IntersectionObserver: nothing should stay hidden behind a scroll that never comes.
    const { container } = render(<ScrollStory />)
    expect(container.querySelectorAll(".auth-bubble-sent[data-shown]").length).toBe(4)
  })
})
