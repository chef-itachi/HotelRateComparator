export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class ValidationError extends AppError {
  readonly details?: unknown;

  constructor(message: string, details?: unknown) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }
}

export class BadGatewayError extends AppError {
  constructor(message = 'All hotel suppliers failed or timed out') {
    super(message, 502, 'SUPPLIERS_UNAVAILABLE');
  }
}

export class RequestCancelledError extends AppError {
  constructor(message = 'Search request was cancelled') {
    super(message, 499, 'REQUEST_CANCELLED');
  }
}
