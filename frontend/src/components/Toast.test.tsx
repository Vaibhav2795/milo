import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ToastProvider, useToast } from "./Toast"

function Trigger({ message }: { message: string }) {
  const toast = useToast()
  return (
    <button type='button' onClick={() => toast.show(message)}>
      Save
    </button>
  )
}

describe("Toast", () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it("announces a completion message and removes it after a few seconds", () => {
    vi.useFakeTimers()
    render(
      <ToastProvider>
        <Trigger message='Budget saved' />
      </ToastProvider>,
    )
    act(() => screen.getByRole("button", { name: "Save" }).click())
    expect(screen.getByRole("status").textContent).toBe("Budget saved")
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.getByRole("status").textContent).toBe("")
  })

  it("does nothing without a provider", () => {
    render(<Trigger message='Budget saved' />)
    expect(() => screen.getByRole("button", { name: "Save" }).click()).not.toThrow()
  })
})
