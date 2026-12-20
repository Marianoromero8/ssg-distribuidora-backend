// Normalización de datos de contacto para comparar clientes sin que importen
// espacios, guiones, puntos ni mayúsculas (control anti-duplicados).

export function onlyDigits(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits.length > 0 ? digits : null;
}

/** DNI: solo dígitos, sin ceros a la izquierda (07.123.456 == 7123456). */
export function normalizeDni(value: string | null | undefined): string | null {
  const digits = onlyDigits(value);
  if (!digits) return null;
  const trimmed = digits.replace(/^0+/, '');
  return trimmed.length > 0 ? trimmed : null;
}

/** CUIT/CUIL: 11 dígitos sin guiones. */
export function normalizeCuit(value: string | null | undefined): string | null {
  return onlyDigits(value);
}

/**
 * DNI contenido en un CUIT/CUIL de persona física (prefijos 20, 23, 24, 27):
 * 20-12345678-9 → 12345678. Para sociedades (30, 33, 34) no hay DNI.
 */
export function dniFromCuit(cuitNorm: string | null): string | null {
  if (!cuitNorm || cuitNorm.length !== 11) return null;
  if (!['20', '23', '24', '27'].includes(cuitNorm.slice(0, 2))) return null;
  return normalizeDni(cuitNorm.slice(2, 10));
}

/**
 * Teléfono argentino: solo dígitos, sin prefijo de país (54 / 549) ni el 0 de
 * discado local. "+54 9 291 452-1234" y "0291 4521234" quedan iguales.
 */
export function normalizePhone(value: string | null | undefined): string | null {
  let digits = onlyDigits(value);
  if (!digits) return null;
  if (digits.startsWith('549') && digits.length > 11) digits = digits.slice(3);
  else if (digits.startsWith('54') && digits.length > 10) digits = digits.slice(2);
  digits = digits.replace(/^0/, '');
  return digits.length > 0 ? digits : null;
}

export function normalizeEmail(value: string | null | undefined): string | null {
  const email = (value ?? '').trim().toLowerCase();
  return email.length > 0 ? email : null;
}

/** Dirección: mayúsculas, sin acentos ni signos, espacios colapsados. */
export function normalizeAddress(value: string | null | undefined): string | null {
  const address = (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return address.length > 0 ? address : null;
}
