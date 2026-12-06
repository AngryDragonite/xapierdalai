/* TEST-ONLY: jest stubs of the cross-module contracts (gamification, notifications, activity, ai). */
import { EMPTY_REWARDS } from '../../gamification/gamification.service';

export function contractStubs() {
  return {
    gamification: {
      onEvent: jest.fn().mockResolvedValue(EMPTY_REWARDS),
      getProfileStats: jest.fn().mockResolvedValue({
        xp: 0, level: 1, xpIntoLevel: 0, xpForNextLevel: 100, rank: 'Profesjonalny odkładacz', globalStreak: 0, longestGlobalStreak: 0, legendaryPraiseUnlocked: false,
      }),
      getGoalStreak: jest.fn().mockResolvedValue({ current: 0, longest: 0 }),
      flagAnomaly: jest.fn().mockResolvedValue(undefined),
    },
    notifications: {
      onUserEvent: jest.fn().mockResolvedValue(undefined),
      registerDeviceToken: jest.fn().mockResolvedValue(undefined),
    },
    activity: { publish: jest.fn().mockResolvedValue(undefined) },
    ai: { getComment: jest.fn().mockResolvedValue(null) },
  };
}
