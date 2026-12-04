import { USE_MOCK } from '@/api/http'

/** The role picker is for dev builds and demo (mock) mode only. Production builds use Microsoft sign-in. */
export const ALLOW_ROLE_PICKER = import.meta.env.DEV || USE_MOCK
