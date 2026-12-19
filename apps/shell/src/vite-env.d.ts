interface ImportMetaEnv {
  /** The backend, ending in `/api`. */
  readonly VITE_API_URL?: string;
  /** The accounts app, where people sign in, add an account and choose one. Unset, it is the accounts app's development address. */
  readonly VITE_ACCOUNTS_URL?: string;
  /** Admin, linked from an administrator's account menu. Unset, the menu has no link to it. */
  readonly VITE_ADMIN_URL?: string;
  /** Help, privacy and terms, at the foot of Yahel Account's menu. Unset, the link is left out. */
  readonly VITE_HELP_URL?: string;
  readonly VITE_PRIVACY_URL?: string;
  readonly VITE_TERMS_URL?: string;
  /** `local` lets a build fall back to development addresses. Set by `pnpm build`; never by a release. */
  readonly VITE_LOCAL_BUILD?: string;
}
