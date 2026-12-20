export class AppError extends Error {
  public readonly statusCode: number;
  // Datos estructurados opcionales para el cliente (ej. coincidencias de un
  // alta de cliente duplicada). Si están, el errorHandler los devuelve.
  public readonly details?: unknown;

  constructor(message: string, statusCode: number, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
