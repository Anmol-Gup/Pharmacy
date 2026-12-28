const zone = 'Asia/Kolkata'
export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: zone }).format(new Date(iso))
export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: zone }).format(new Date(iso))
export const formatMoney = (n: number | null) =>
  n === null ? 'Not provided' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n)

export const STOCK_INTERVAL_DAYS = 7
export const stockDue = (iso: string | null) =>
  !iso || Date.now() - new Date(iso).getTime() >= STOCK_INTERVAL_DAYS * 86_400_000
export const daysUntilDue = (iso: string) =>
  Math.max(1, Math.ceil(STOCK_INTERVAL_DAYS - (Date.now() - new Date(iso).getTime()) / 86_400_000))
