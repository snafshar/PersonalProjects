// Defaults for new installations. Existing orders keep the terms shown at checkout.
export const cents = Object.freeze({ standard: 5, professional: 8, express: 12, premium: 16 })
export const fixedPlans = Object.freeze(Object.keys(cents))
export const allPlans = Object.freeze([...fixedPlans, 'custom'])
export const turnaround = {
  standard: { minimumHours: 24, wordsPerDay: 2000 },
  professional: { minimumHours: 36, wordsPerDay: 1500 },
  express: { minimumHours: 8, wordsPerDay: 3000 },
  premium: { minimumHours: 48, wordsPerDay: 1200 },
}
export const certificates = {
  standard: false,
  professional: true,
  express: true,
  premium: true,
  custom: true,
}
const names = {
  standard: ['Standard', 'استاندارد'],
  professional: ['Professional', 'حرفه‌ای'],
  express: ['Express', 'فوری'],
  premium: ['Premium', 'ویژه'],
  custom: ['Custom', 'سفارشی'],
}
export function planName(id, fa = false) {
  return names[id]?.[fa ? 1 : 0] || id
}

// The Standard numbers are a reference only for Custom proposals.
export function estimateFor(settings, plan, words) {
  const id = plan === 'custom' ? 'standard' : plan
  const { minimumHours, wordsPerDay } = settings.turnaround[id]
  return {
    price: (words * settings.cents[id]) / 100,
    hours: Math.max(minimumHours, Math.ceil((words * 24) / wordsPerDay)),
    certificate: settings.certificates[id],
  }
}
export function duration(hours, fa = false) {
  if (!hours) return '—'
  const days = Math.floor(hours / 24)
  const rest = hours % 24
  const count = (value, unit) =>
    fa
      ? value.toLocaleString('fa-IR') + ' ' + unit
      : value.toLocaleString('en-US') + ' ' + unit + (value === 1 ? '' : 's')
  return [days && count(days, fa ? 'روز' : 'day'), rest && count(rest, fa ? 'ساعت' : 'hour')]
    .filter(Boolean)
    .join(fa ? ' و ' : ' ')
}
