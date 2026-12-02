/** The backend's answer (402) to any admin request but reading the workspace, until the workspace has started its trial or subscribed. */
export const SUBSCRIPTION_REQUIRED = 'SUBSCRIPTION_REQUIRED';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | undefined;
  readonly validationErrors: string[] | undefined;
  /** Seconds until the request may be tried again, when the server said (`Retry-After`). */
  readonly retryAfter: number | undefined;
  /** Free alternatives the server offered when an address is taken (`ADDRESS_UNAVAILABLE`). */
  readonly suggestions: string[] | undefined;
  /** The rest of the envelope's `meta`: what the refusal is about, such as the rows of a batch (`rows`) or a limit (`limit`, `used`). */
  readonly details: Readonly<Record<string, unknown>>;

  constructor(init: { status: number; code: string; message: string; requestId?: string; validationErrors?: string[]; retryAfter?: number; suggestions?: string[]; details?: Record<string, unknown> }) {
    super(init.message);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code;
    this.requestId = init.requestId;
    this.validationErrors = init.validationErrors;
    this.retryAfter = init.retryAfter;
    this.suggestions = init.suggestions;
    this.details = init.details ?? {};
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  get isNetwork() {
    return this.status === 0;
  }

  get isSubscriptionRequired() {
    return this.status === 402 && this.code === SUBSCRIPTION_REQUIRED;
  }
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;

export const isSubscriptionRequired = (value: unknown): value is ApiError => isApiError(value) && value.isSubscriptionRequired;
