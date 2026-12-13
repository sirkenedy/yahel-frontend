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

/** A unit can be deleted only when empty (422). Its `details` say how many people and which units are still in it. */
export const OU_NOT_EMPTY = 'OU_NOT_EMPTY';

export interface UnitNotEmptyDetails {
  people: number;
  subUnits: { _id: string; name: string }[];
}

export const isUnitNotEmpty = (value: unknown): value is ApiError & { details: UnitNotEmptyDetails } => isApiError(value) && value.code === OU_NOT_EMPTY;

/** The Guests unit cannot have units inside it, by creating or by moving (422). It carries no details. */
export const OU_GUEST_NO_CHILDREN = 'OU_GUEST_NO_CHILDREN';

/** Guests always stay in the Guests unit and nobody else moves into it (422). A bulk move reports it per person under `failed[].code` instead. */
export const MEMBER_GUEST_UNIT_LOCKED = 'MEMBER_GUEST_UNIT_LOCKED';

/** Inviting would pass the organisation's free guests, 5 for each paid seat (402). `details` say how many it may have, has and asked for. */
export const GUEST_LIMIT_REACHED = 'GUEST_LIMIT_REACHED';

export interface GuestLimitDetails {
  limit: number;
  used: number;
  requested: number;
}

export const isGuestLimitReached = (value: unknown): value is ApiError & { details: GuestLimitDetails } => isApiError(value) && value.code === GUEST_LIMIT_REACHED;

/** Too many requests in a short time (429). On the guest invite, `details.limit` is how many invitations an hour are allowed. */
export const TOO_MANY_REQUESTS = 'TOO_MANY_REQUESTS';

/** The organisation has no verified domain yet, so it can't invite guests (422). */
export const DOMAIN_NOT_VERIFIED = 'DOMAIN_NOT_VERIFIED';
/** A directory a unit's saved Visibility still uses can't be deleted (409). Its `details.units` name the units. */
export const DIRECTORY_IN_USE = 'DIRECTORY_IN_USE';

export interface DirectoryInUseDetails {
  units: { _id: string; name: string }[];
}

export const isDirectoryInUse = (value: unknown): value is ApiError & { details: DirectoryInUseDetails } => isApiError(value) && value.code === DIRECTORY_IN_USE;

/** Another directory has that name, case ignored (409). */
export const DIRECTORY_NAME_TAKEN = 'DIRECTORY_NAME_TAKEN';

/** The organisation has its 100 custom directories (409). */
export const DIRECTORY_LIMIT_REACHED = 'DIRECTORY_LIMIT_REACHED';

/** Only a security group can carry a setting or be in a custom directory (422); `details.groups` lists the others' ids. */
export const GROUP_NOT_SECURITY = 'GROUP_NOT_SECURITY';

/** The organisation's own setting can't be removed: it has nothing to follow (422). */
export const POLICY_TOP_LEVEL_FIXED = 'POLICY_TOP_LEVEL_FIXED';

/** The priority order sent doesn't match the list as it is now, which someone else changed (409). */
export const POLICY_ORDER_MISMATCH = 'POLICY_ORDER_MISMATCH';

/** The group isn't on the setting's priority list any more (404). */
export const POLICY_GROUP_NOT_LISTED = 'POLICY_GROUP_NOT_LISTED';
