export class AppError extends Error {
  statusCode: number;
  code?: string;
  details?: Record<string, unknown>;

  constructor(statusCode: number, message: string, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function isDuplicateKeyError(err: unknown): err is { code: number; keyPattern?: Record<string, unknown> } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  );
}

export function getDuplicateKeyMessage(err: { keyPattern?: Record<string, unknown> }): string {
  const keys = Object.keys(err.keyPattern ?? {});
  if (keys.includes('nameLower') && keys.includes('tenantId')) {
    return 'A project with this name already exists in this workspace';
  }
  if (keys.includes('nameLower') || keys.includes('slug')) {
    return 'Organization name is already taken';
  }
  if (keys.includes('url')) {
    return 'A monitor with this URL already exists in this workspace';
  }
  if (keys.includes('email')) {
    return 'Email already registered';
  }
  return 'A record with these unique details already exists';
}
