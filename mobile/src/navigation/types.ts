import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Intro: undefined;
  Auth: { mode?: 'login' | 'register' } | undefined;
  ForgotPassword: { email?: string } | undefined;
};

export type OnboardingStackParamList = {
  ProfileSetup: undefined;
  Personality: undefined;
  RoastLevel: undefined;
  SampleRoast: undefined;
  NotificationHours: undefined;
  UsageAccess: undefined;
  MonitoredApps: undefined;
  FirstGoal: undefined;
};

/** TODO(spec §5): final bottom navigation layout is undecided. */
export type MainTabParamList = {
  Dashboard: undefined;
  Goals: undefined;
  ScreenTime: undefined;
  /** params aligned with mobile-features src/features/routes.ts (FeatureParamList) */
  Social: { section?: 'friends' | 'groups' | 'feed' | 'taunts' } | undefined;
  Reports: { groupId?: string } | undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<MainTabParamList> | undefined;
  GoalEditor: { goalId?: string } | undefined;
  GoalDetail: { goalId: string };
  SettingsCharacter: undefined;
  SettingsNotifications: undefined;
  SettingsPrivacy: undefined;
  SettingsAccount: undefined;
  MonitoredAppsSettings: undefined;
  GroupDetail: { groupId: string };
  ReportDetail: { reportId: string };
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
