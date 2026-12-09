/** True when a decimal string is a positive amount, without converting to a float. */
export function isPositiveDecimal(value: string): boolean {
  const trimmed = value.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return false
  return !/^0+(\.0+)?$/.test(trimmed)
}

function toMinor(amount: string): bigint {
  const negative = amount.trim().startsWith("-")
  const unsigned = amount.trim().replace(/^-/, "")
  const [whole = "0", fraction = ""] = unsigned.split(".")
  const minor = BigInt(whole || "0") * 100n + BigInt((fraction + "00").slice(0, 2))
  return negative ? -minor : minor
}

function fromMinor(minor: bigint): string {
  const negative = minor < 0n
  const absolute = negative ? -minor : minor
  const whole = absolute / 100n
  const fraction = absolute % 100n
  const text = fraction === 0n ? whole.toString() : `${whole}.${fraction.toString().padStart(2, "0")}`
  return negative ? `-${text}` : text
}

/** Sum decimal-string amounts using integer paise. */
export function sumDecimals(amounts: string[]): string {
  return fromMinor(amounts.reduce((total, amount) => total + toMinor(amount), 0n))
}

/** Display magnitude of a backend remaining string, including a leading minus. */
export function decimalMagnitude(amount: string): string {
  return amount.trim().replace(/^-/, "")
}
