export const money = (n: number | null | undefined) => {
  const v = Number(n ?? 0)
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`
}
