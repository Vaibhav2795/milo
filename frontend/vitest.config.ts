import { defineConfig, configDefaults } from "vitest/config"
import react from "@vitejs/plugin-react"

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // Retired dashboard pages, kept for reference only.
    exclude: [...configDefaults.exclude, "archive/**"],
  },
})
