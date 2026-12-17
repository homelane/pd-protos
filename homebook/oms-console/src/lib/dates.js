// Date helpers. Whole days only: the OMS reasons in days, not milliseconds.
export const DAY = 86400000
export const startOfDay = (d) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
export const addDays = (d, n) => new Date(startOfDay(d).getTime() + n * DAY)
export const diffDays = (a, b) => Math.round((startOfDay(a) - startOfDay(b)) / DAY)
export const maxDate = (...ds) => new Date(Math.max(...ds.filter(Boolean).map((d) => d.getTime())))
export const minDate = (...ds) => new Date(Math.min(...ds.filter(Boolean).map((d) => d.getTime())))
export const today = () => startOfDay(new Date())
const pad2 = (n) => String(n).padStart(2, '0')
export const isoDate = (d) => (d ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` : null)
export const monthKey = (d) => (d ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}` : null)
export const monthLabel = (key) => {
  if (!key) return ''
  const [y, m] = key.split('-')
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1]} ${y}`
}
