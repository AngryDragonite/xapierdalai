export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
/** TODO(spec §4/§21): session lifetime undecided. */
export const PROVISIONAL_REFRESH_TOKEN_TTL_DAYS = 30;
export const BCRYPT_ROUNDS = 10;
/** TODO(spec §21): password policy undecided. */
export const PROVISIONAL_MIN_PASSWORD_LENGTH = 8;
/** Password reset by e-mail code. */
export const RESET_CODE_TTL_MINUTES = 15;
/** wrong guesses per code before it stops working */
export const RESET_CODE_MAX_ATTEMPTS = 5;
/** codes a user may request per hour (admin-triggered mails are not limited) */
export const RESET_CODE_MAX_PER_HOUR = 3;
export const RESET_CODE_BCRYPT_ROUNDS = 8;
// TODO(spec §4): other login methods (Google, Apple, magic link…) undecided – only email+password for now.
