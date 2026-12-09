import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AuthProvider } from "./AuthProvider"
import { useAuth } from "./useAuth"

const user = { id: "user-1", email: "vaibhav@example.com" }

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

function Probe() {
  const auth = useAuth()
  return (
    <div>
      <p>{auth.isLoading ? "loading" : auth.isAuthenticated ? "authenticated" : "unauthenticated"}</p>
      <p>{auth.user?.email ?? "none"}</p>
      <p>{Object.keys(auth).sort().join(",")}</p>
      <button type="button" onClick={() => void auth.login("vaibhav@example.com", "password123")}>
        Login
      </button>
      <button type="button" onClick={() => void auth.register("vaibhav@example.com", "password123")}>
        Register
      </button>
      <button type="button" onClick={() => void auth.logout()}>
        Logout
      </button>
      <button type="button" onClick={() => void auth.refreshUser()}>
        Refresh
      </button>
      <button type="button" onClick={() => auth.startGoogleLogin()}>
        Google
      </button>
    </div>
  )
}

function renderAuth() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

describe("AuthProvider", () => {
  it("starts loading, then authenticates from /api/auth/me", async () => {
    let resolveMe: (response: Response) => void = () => undefined
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveMe = resolve
        }),
    )
    vi.stubGlobal("fetch", fetchMock)

    renderAuth()
    expect(screen.getByText("loading")).toBeTruthy()

    resolveMe(jsonResponse({ user }))
    expect(await screen.findByText("authenticated")).toBeTruthy()
    expect(screen.getByText(user.email)).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/me",
      expect.objectContaining({ credentials: "include" }),
    )
    expect(screen.getByText(/isAuthenticated/).textContent).not.toMatch(/token|milo_session/)
    expect(localStorage.getItem("milo_session")).toBeNull()
    expect(sessionStorage.getItem("milo_session")).toBeNull()
  })

  it("treats a 401 from /api/auth/me as signed out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ message: "Authentication required" }, 401)),
    )

    renderAuth()
    expect(await screen.findByText("unauthenticated")).toBeTruthy()
    expect(screen.getByText("none")).toBeTruthy()
  })

  it("logs in and registers through the session endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: "Authentication required" }, 401))
      .mockResolvedValueOnce(jsonResponse({ user }))
      // After signing in, the account is read again for the name.
      .mockResolvedValueOnce(jsonResponse({ user }))
      .mockResolvedValueOnce(jsonResponse({ user: { ...user, email: "new@example.com" } }, 201))
    vi.stubGlobal("fetch", fetchMock)

    renderAuth()
    await screen.findByText("unauthenticated")
    await userEvent.click(screen.getByRole("button", { name: "Login" }))
    expect(await screen.findByText("authenticated")).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ email: "vaibhav@example.com", password: "password123" }),
      }),
    )

    await userEvent.click(screen.getByRole("button", { name: "Register" }))
    expect(await screen.findByText("new@example.com")).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/register",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    )
    expect(localStorage.getItem("milo_session")).toBeNull()
  })

  it("logs out and clears the user", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ user }))
      .mockResolvedValueOnce(jsonResponse({ success: true }))
    vi.stubGlobal("fetch", fetchMock)

    renderAuth()
    await screen.findByText("authenticated")
    await userEvent.click(screen.getByRole("button", { name: "Logout" }))
    expect(await screen.findByText("unauthenticated")).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    )
  })

  it("refreshes the current user and restores them after a remount", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ user }))
      .mockResolvedValueOnce(jsonResponse({ user: { ...user, email: "updated@example.com" } }))
      .mockResolvedValueOnce(jsonResponse({ user }))
    vi.stubGlobal("fetch", fetchMock)

    const view = renderAuth()
    await screen.findByText(user.email)
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }))
    expect(await screen.findByText("updated@example.com")).toBeTruthy()

    view.unmount()
    renderAuth()
    expect(await screen.findByText(user.email)).toBeTruthy()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
  })

  it("starts Google sign-in with a browser redirect", async () => {
    const assign = vi.fn()
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ message: "Authentication required" }, 401)))
    vi.stubGlobal("location", { assign })

    renderAuth()
    await screen.findByText("unauthenticated")
    await userEvent.click(screen.getByRole("button", { name: "Google" }))
    expect(assign).toHaveBeenCalledWith("/api/auth/google")
  })
})
