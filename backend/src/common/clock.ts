/** Single source of "now" so services stay testable (tests override `clock.now`). */
export const clock = {
  now: (): Date => new Date(),
};
