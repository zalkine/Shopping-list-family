// Phone numbers are stored digits-only in international form, as WhatsApp sends them (972501234567).

/** Accepts "050-123-4567", "+972 50 123 4567", "00972..."; Israeli local numbers get 972. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/[^\d+]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  else if (d.startsWith('00')) d = d.slice(2)
  else if (d.startsWith('0')) d = '972' + d.slice(1)
  // "+972 050...": the local 0 doesn't belong after the country code
  if (d.startsWith('9720')) d = '972' + d.slice(4)
  return /^\d{8,15}$/.test(d) ? d : null
}

/** 972501234567 -> 050-123-4567; other countries -> +<digits>. */
export function formatPhone(phone: string): string {
  if (phone.startsWith('972') && phone.length === 12) {
    const local = '0' + phone.slice(3)
    return `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`
  }
  return '+' + phone
}
