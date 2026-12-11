import { ADULT_AGE, MINOR_MAX_ROAST_LEVEL, type RoastLevel } from '../shared';

/**
 * Current age from the number declared at registration: declared age + full years since the declaration.
 * It is a lower bound of the real age (a 17-year-old stays a minor for a full year after signing up), which
 * keeps forced censorship on rather than lifting it too early. null = account from before age was asked.
 */
export function currentAge(
  declaredAge: number | null | undefined,
  declaredAt: Date | null | undefined,
  now: Date,
): number | null {
  if (declaredAge === null || declaredAge === undefined || !declaredAt)
    return null;
  let years = now.getUTCFullYear() - declaredAt.getUTCFullYear();
  const anniversary = new Date(declaredAt.getTime());
  anniversary.setUTCFullYear(declaredAt.getUTCFullYear() + years);
  if (anniversary.getTime() > now.getTime()) years--;
  return declaredAge + Math.max(0, years);
}

export const isMinorAge = (age: number | null): boolean =>
  age !== null && age < ADULT_AGE;

/** Roast level actually used for AI texts: minors never get more than MINOR_MAX_ROAST_LEVEL. */
export function effectiveRoastLevel(
  level: number,
  isMinor: boolean,
): RoastLevel {
  const v = Math.min(5, Math.max(1, Math.round(level))) as RoastLevel;
  return isMinor ? (Math.min(v, MINOR_MAX_ROAST_LEVEL) as RoastLevel) : v;
}

/** Same for a raw user row (declaredAge/declaredAgeAt). */
export function isMinorUser(
  u: { declaredAge: number | null; declaredAgeAt: Date | null },
  now: Date,
): boolean {
  return isMinorAge(currentAge(u.declaredAge, u.declaredAgeAt, now));
}
