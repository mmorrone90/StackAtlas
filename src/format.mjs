export const moneyFormatters = new Map();

export function formatMoney(n, currency = "USD") {
  const value = Number(n) || 0;
  let fmt = moneyFormatters.get(currency);
  if (fmt === undefined) {
    try {
      fmt = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      });
    } catch {
      fmt = null;
    }
    moneyFormatters.set(currency, fmt);
  }
  if (!fmt) return currency + " " + value.toFixed(2);
  return fmt.format(value);
}
