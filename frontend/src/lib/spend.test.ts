import { describe, expect, it } from "vitest"
import { compactCount, inr, usd } from "./spend"

describe("spend formatting", () => {
  it("keeps the precision that matters at each size", () => {
    expect(inr(0, 88)).toBe("₹0")
    expect(inr(0.0003, 88)).toBe("₹0.026")
    expect(inr(0.25, 88)).toBe("₹22.00")
    expect(inr(20, 88)).toBe("₹1,760")
    expect(usd(0.000295)).toBe("$0.0003")
    expect(usd(3.456)).toBe("$3.46")
    expect(compactCount(1284)).toBe("1,284")
    expect(compactCount(12900)).toBe("12.9K")
  })
})
