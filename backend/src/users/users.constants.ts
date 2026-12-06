import type { RoastMode } from '../shared';

/** TODO(spec §9): max number of AI notifications per day undecided – users may only lower the default budget (5). */
export const PROVISIONAL_MAX_DAILY_NOTIFICATION_BUDGET = 5;
/** TODO(spec §9): how many quiet-hour ranges a user may define. */
export const PROVISIONAL_MAX_QUIET_HOUR_RANGES = 5;
/** TODO(spec §8): only FIXED roast mode has business rules; DYNAMIC/RANDOM/CHAOS rejected until decided. */
export const SUPPORTED_ROAST_MODES: RoastMode[] = ['FIXED'];
/** TODO(spec §4): username rules (length/charset) undecided. */
export const PROVISIONAL_USERNAME_RE = /^[a-zA-Z0-9_.]{3,24}$/;
/** TODO(spec §4): avatar format undecided (preset key or URL). Max stored length. */
export const PROVISIONAL_AVATAR_MAX_LENGTH = 500;
