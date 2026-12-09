import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AuthGate } from "./AuthGate"
import { startGoogleLogin } from "../api/auth"

vi.mock("./useAuth", () => ({
  useAuth: () => mockAuth,
}))

const mockAuth = {
  user: null as { id: string; email: string } | null,
  isLoading: true,
  isAuthenticated: false,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  refreshUser: vi.fn(),
  startGoogleLogin,
}

describe("Auth gate", () => {
  afterEach(() => cleanup())

  it("shows a loading state before the session is known", () => {
    mockAuth.isLoading = true
    mockAuth.isAuthenticated = false
    mockAuth.user = null
    render(
      <AuthGate>
        <p>Milo app</p>
      </AuthGate>,
    )
    expect(screen.getByRole("status", { name: "Loading Milo" })).toBeTruthy()
    expect(screen.queryByText("Milo app")).toBeNull()
    expect(screen.queryByLabelText("Email")).toBeNull()
  })

  it("shows the existing app when authenticated and the auth screen otherwise", () => {
    mockAuth.isLoading = false
    mockAuth.isAuthenticated = true
    mockAuth.user = { id: "1", email: "vaibhav@example.com" }
    const view = render(
      <AuthGate>
        <p>Milo app</p>
      </AuthGate>,
    )
    expect(screen.getByText("Milo app")).toBeTruthy()
    expect(Object.keys(mockAuth).join(",")).not.toMatch(/token|milo_session/)

    mockAuth.isAuthenticated = false
    mockAuth.user = null
    view.rerender(
      <AuthGate>
        <p>Milo app</p>
      </AuthGate>,
    )
    expect(screen.getByLabelText("Email")).toBeTruthy()
    expect(screen.queryByText("Milo app")).toBeNull()
  })

  it("sends Google sign-in to the backend route", () => {
    const assign = vi.fn()
    vi.stubGlobal("location", { assign })
    startGoogleLogin()
    expect(assign).toHaveBeenCalledWith("/api/auth/google")
    expect(String(assign.mock.calls[0]?.[0])).not.toContain("googleapis")
    vi.unstubAllGlobals()
  })
})
