// Fechas de calendario en hora de Argentina (el servidor corre en UTC: un
// pedido cargado a las 22 h de Bahía Blanca ya es "mañana" en UTC).
const TIME_ZONE = 'America/Argentina/Buenos_Aires';

/** Fecha de hoy en Argentina, 'YYYY-MM-DD'. */
export function argentinaToday(now = new Date()): string {
  // en-CA formatea como YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Suma días a una fecha 'YYYY-MM-DD' (aritmética de calendario, sin husos). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** true si la fecha 'YYYY-MM-DD' cae domingo. */
export function isSunday(date: string): boolean {
  return new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
}

/**
 * Día de reparto por defecto de un pedido: mañana; si mañana es domingo (no se
 * reparte), el lunes.
 */
export function defaultDeliveryDate(now = new Date()): string {
  const tomorrow = addDays(argentinaToday(now), 1);
  return isSunday(tomorrow) ? addDays(tomorrow, 1) : tomorrow;
}
