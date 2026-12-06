export type SocialSection = 'friends' | 'groups' | 'feed' | 'taunts';

/**
 * Route names used by mobile-features screens/push helper to navigate.
 * Navigation itself is owned by mobile-core – if their names differ, change ONLY this file
 * (or pass overrides to routeNotification()).
 */
export const ROUTES = {
  Social: 'Social',
  GroupDetail: 'GroupDetail', // params { groupId }
  Reports: 'Reports',
  ReportDetail: 'ReportDetail', // params { reportId }
  ScreenTime: 'ScreenTime',
} as const;

export type FeatureParamList = {
  Social: { section?: SocialSection } | undefined;
  GroupDetail: { groupId: string };
  Reports: { groupId?: string } | undefined;
  ReportDetail: { reportId: string };
  ScreenTime: undefined;
};
