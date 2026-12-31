export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown, code = "VALIDATION_ERROR") =>
  new AppError(400, code, message, details);

export const unauthorized = (message = "Authentication required") =>
  new AppError(401, "UNAUTHORIZED", message);

export const forbidden = (message = "You do not have permission to perform this action") =>
  new AppError(403, "FORBIDDEN", message);

export const notFound = (message = "Resource not found") =>
  new AppError(404, "NOT_FOUND", message);

export const conflict = (message: string, details?: unknown, code = "CONFLICT") =>
  new AppError(409, code, message, details);

export const tooManyRequests = (message = "Rate limit exceeded. Please try again later.") =>
  new AppError(429, "RATE_LIMITED", message);

export const internalError = (message = "An unexpected error occurred") =>
  new AppError(500, "INTERNAL_ERROR", message);
