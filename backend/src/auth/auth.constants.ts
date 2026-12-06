export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
/** TODO(spec §4/§21): session lifetime undecided. */
export const PROVISIONAL_REFRESH_TOKEN_TTL_DAYS = 30;
export const BCRYPT_ROUNDS = 10;
/** TODO(spec §21): password policy undecided. */
export const PROVISIONAL_MIN_PASSWORD_LENGTH = 8;
// TODO(spec §4): other login methods (Google, Apple, magic link…) undecided – only email+password for now.
