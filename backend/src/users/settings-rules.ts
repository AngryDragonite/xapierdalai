import type { UserSettingsDto } from '../shared';
import { isValidTimeZone } from '../common/time';
import { SUPPORTED_ROAST_MODES } from './users.constants';

/** Cross-field validation of the merged (current + patch) settings. Returns human-readable errors. */
export function validateSettings(s: UserSettingsDto): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(s.roastLevel) || s.roastLevel < 1 || s.roastLevel > 5) errors.push('roastLevel must be 1..5');
  if (!SUPPORTED_ROAST_MODES.includes(s.roastMode)) errors.push(`roastMode ${s.roastMode} is not supported yet`);
  // TODO(spec §9): windows crossing midnight undecided – require start < end for now
  if (s.notificationWindowStart >= s.notificationWindowEnd) errors.push('notificationWindowStart must be before notificationWindowEnd');
  for (const q of s.quietHours) {
    if (q.startMinute === q.endMinute) errors.push('quietHours range must not be empty');
  }
  if (!isValidTimeZone(s.timezone)) errors.push('timezone must be a valid IANA timezone');
  return errors;
}
