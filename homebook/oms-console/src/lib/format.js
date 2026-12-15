// Formatting. Indian numbering per the HomeLane brand rules: no space after
// the rupee symbol, L for lakh, Cr for crore.
export function inr(n) {
  if (n == null || Number.isNaN(Number(n))) return '·'
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(n % 1e7 === 0 ? 0 : 2)}Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(n % 1e5 === 0 ? 0 : 1)}L`
  return `₹${n.toLocaleString('en-IN')}`
}
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const fmtDay = (d) => {
  if (!d) return ''
  const x = d instanceof Date ? d : new Date(d)
  return Number.isNaN(x.getTime()) ? '' : `${String(x.getDate()).padStart(2, '0')} ${MONTHS[x.getMonth()]}`
}
export const fmtDayYear = (d) => {
  if (!d) return ''
  const x = d instanceof Date ? d : new Date(d)
  return Number.isNaN(x.getTime()) ? '' : `${fmtDay(x)} ${x.getFullYear()}`
}
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`
export function relDays(n) {
  if (n === 0) return 'today'
  if (n > 0) return `in ${plural(n, 'day')}`
  return `${plural(-n, 'day')} ago`
}
