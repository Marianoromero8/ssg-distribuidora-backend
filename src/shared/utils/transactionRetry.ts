// Postgres SQLSTATE 40P01 = deadlock_detected, 40001 = serialization_failure.
// Aun lockeando siempre en el mismo orden, transacciones muy concurrentes sobre
// las mismas filas pueden chocar esporádicamente: reintentar la transacción
// completa es la mitigación estándar recomendada por Postgres.
const RETRYABLE_CODES = new Set(['40P01', '40001']);

export async function withTransactionRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const code = (err as { parent?: { code?: string } })?.parent?.code;
      const isRetryable = !!code && RETRYABLE_CODES.has(code);
      if (!isRetryable || attempt === attempts) throw err;
      await new Promise((resolve) => setTimeout(resolve, 30 * attempt + Math.random() * 50));
    }
  }
  throw new Error('unreachable');
}
