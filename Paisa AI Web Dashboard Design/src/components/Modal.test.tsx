import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { project, rubberband } from "../lib/spring"
import Modal from "./Modal"

describe("Modal", () => {
  afterEach(cleanup)

  it("is a named dialog that takes focus", () => {
    render(
      <Modal onClose={vi.fn()} labelledBy='t'>
        <h3 id='t'>Edit budget</h3>
        <button type='button'>Save</button>
      </Modal>,
    )
    expect(screen.getByRole("dialog", { name: "Edit budget" })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Save" }))
  })

  it("closes on Escape and on the backdrop", async () => {
    const onClose = vi.fn()
    const { container } = render(
      <Modal onClose={onClose} label='Example'>
        <button type='button'>Ok</button>
      </Modal>,
    )
    await userEvent.keyboard("{Escape}")
    fireEvent.click(container.ownerDocument.querySelector(".modal-scrim")!)
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it("ignores Escape and the backdrop while not dismissible", async () => {
    const onClose = vi.fn()
    render(
      <Modal onClose={onClose} label='Saving' dismissible={false}>
        <button type='button'>Ok</button>
      </Modal>,
    )
    await userEvent.keyboard("{Escape}")
    fireEvent.click(document.querySelector(".modal-scrim")!)
    expect(onClose).not.toHaveBeenCalled()
  })

  it("returns focus to the trigger when it closes", async () => {
    const trigger = document.createElement("button")
    document.body.appendChild(trigger)
    trigger.focus()
    const { unmount } = render(
      <Modal onClose={vi.fn()} label='Example'>
        <button type='button'>Ok</button>
      </Modal>,
    )
    unmount()
    await Promise.resolve()
    expect(document.activeElement).toBe(trigger)
    trigger.remove()
  })
})

describe("gesture maths", () => {
  it("projects a flick forward and resists past the edge", () => {
    expect(project(0)).toBe(0)
    expect(project(1000)).toBeCloseTo(499, 0)
    expect(Math.abs(rubberband(-200, 400))).toBeLessThan(200)
    expect(Math.abs(rubberband(-400, 400))).toBeLessThan(Math.abs(rubberband(-200, 400)) * 2)
  })
})
