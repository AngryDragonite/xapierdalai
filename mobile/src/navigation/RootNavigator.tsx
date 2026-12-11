import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { DarkTheme, NavigationContainer, createNavigationContainerRef, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSession } from '../state/session';
import { setBackgroundSyncEnabled, startScreenTimeAutoSync } from '../state/screenTime';
import { listenForTokenRefresh, registerForPush } from '../state/push';
import { colors } from '../theme';
import { AppText, Button, Screen } from '../components/ui';
import { ErrorState, LoadingState } from '../components/states';
import type { AuthStackParamList, MainTabParamList, OnboardingStackParamList, RootStackParamList } from './types';
import { Icon, type IconName } from '../components/Icon';
import { AppHeader } from '../components/AppHeader';

// auth + onboarding
import IntroScreen from '../screens/onboarding/IntroScreen';
import AuthScreen from '../screens/auth/AuthScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import ProfileSetupScreen from '../screens/onboarding/ProfileSetupScreen';
import PersonalityScreen from '../screens/onboarding/PersonalityScreen';
import RoastLevelScreen from '../screens/onboarding/RoastLevelScreen';
import SampleRoastScreen from '../screens/onboarding/SampleRoastScreen';
import NotificationHoursScreen from '../screens/onboarding/NotificationHoursScreen';
import UsageAccessScreen from '../screens/onboarding/UsageAccessScreen';
import MonitoredAppsScreen from '../screens/onboarding/MonitoredAppsScreen';
import FirstGoalScreen from '../screens/onboarding/FirstGoalScreen';
// main (mobile-core)
import DashboardScreen from '../screens/dashboard/DashboardScreen';
import GoalsScreen from '../screens/goals/GoalsScreen';
import GoalEditorScreen from '../screens/goals/GoalEditorScreen';
import GoalDetailScreen from '../screens/goals/GoalDetailScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import SettingsCharacterScreen from '../screens/profile/SettingsCharacterScreen';
import SettingsNotificationsScreen from '../screens/profile/SettingsNotificationsScreen';
import SettingsPrivacyScreen from '../screens/profile/SettingsPrivacyScreen';
import SettingsAccountScreen from '../screens/profile/SettingsAccountScreen';
import MonitoredAppsSettingsScreen from '../screens/profile/MonitoredAppsSettingsScreen';
// main (mobile-features)
import ScreenTimeScreen from '../screens/screentime/ScreenTimeScreen';
import SocialScreen from '../screens/social/SocialScreen';
import GroupDetailScreen from '../screens/social/GroupDetailScreen';
import ReportsScreen from '../screens/reports/ReportsScreen';
import ReportDetailScreen from '../screens/reports/ReportDetailScreen';

export const navRef = createNavigationContainerRef<RootStackParamList>();

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const OnbStack = createNativeStackNavigator<OnboardingStackParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

/** TODO(spec §20): provisional navigation theme from src/theme. */
const navTheme: Theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, primary: colors.primary, background: colors.bg, card: colors.surface, text: colors.text, border: colors.border, notification: colors.primary },
};

const stackOptions: NativeStackNavigationOptions = {
  header: props => <AppHeader {...props} />,
  contentStyle: { backgroundColor: colors.bg },
};

/** TODO(spec §5): final bottom navigation (tabs, order) undecided. */
const TAB_ICON: Record<keyof MainTabParamList, IconName> = {
  Dashboard: 'home',
  Goals: 'target',
  ScreenTime: 'phone',
  Social: 'users',
  Reports: 'skull',
  Profile: 'user',
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textDim,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        tabBarIcon: ({ color }) => <Icon name={TAB_ICON[route.name]} size={22} color={color} />,
      })}>
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Dashboard' }} />
      <Tab.Screen name="Goals" component={GoalsScreen} options={{ title: 'Cele' }} />
      <Tab.Screen name="ScreenTime" component={ScreenTimeScreen} options={{ title: 'Screen Time' }} />
      <Tab.Screen name="Social" component={SocialScreen} options={{ title: 'Ekipa' }} />
      <Tab.Screen name="Reports" component={ReportsScreen} options={{ title: 'Raporty' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profil' }} />
    </Tab.Navigator>
  );
}

function MainStack() {
  const { me } = useSession();
  const consent = useRef<boolean | undefined>(me?.settings.trackingConsent);
  consent.current = me?.settings.trackingConsent;
  // mobile-features: foreground screen-time auto sync while logged in
  useEffect(() => startScreenTimeAutoSync(() => consent.current), []);
  // background sync (Android WorkManager) only while tracking consent is on
  const trackingConsent = !!me?.settings.trackingConsent;
  useEffect(() => {
    setBackgroundSyncEnabled(trackingConsent);
  }, [trackingConsent]);

  return (
    <RootStack.Navigator screenOptions={stackOptions}>
      <RootStack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
      <RootStack.Screen name="GoalEditor" component={GoalEditorScreen} options={({ route }) => ({ title: route.params?.goalId ? 'Edytuj cel' : 'Nowy cel' })} />
      <RootStack.Screen name="GoalDetail" component={GoalDetailScreen} options={{ title: 'Cel' }} />
      <RootStack.Screen name="SettingsCharacter" component={SettingsCharacterScreen} options={{ title: 'Postać i roast' }} />
      <RootStack.Screen name="SettingsNotifications" component={SettingsNotificationsScreen} options={{ title: 'Powiadomienia' }} />
      <RootStack.Screen name="SettingsPrivacy" component={SettingsPrivacyScreen} options={{ title: 'Prywatność' }} />
      <RootStack.Screen name="SettingsAccount" component={SettingsAccountScreen} options={{ title: 'Konto' }} />
      <RootStack.Screen name="MonitoredAppsSettings" component={MonitoredAppsSettingsScreen} options={{ title: 'Monitorowane aplikacje' }} />
      <RootStack.Screen name="GroupDetail" component={GroupDetailScreen} options={{ title: 'Grupa' }} />
      <RootStack.Screen name="ReportDetail" component={ReportDetailScreen} options={{ title: 'Raport' }} />
    </RootStack.Navigator>
  );
}

function AuthFlow() {
  return (
    <AuthStack.Navigator screenOptions={{ ...stackOptions, headerShown: false }}>
      <AuthStack.Screen name="Intro" component={IntroScreen} />
      <AuthStack.Screen name="Auth" component={AuthScreen} />
      <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
    </AuthStack.Navigator>
  );
}

function OnboardingFlow() {
  return (
    <OnbStack.Navigator screenOptions={{ ...stackOptions, headerShown: false }}>
      <OnbStack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
      <OnbStack.Screen name="Personality" component={PersonalityScreen} />
      <OnbStack.Screen name="RoastLevel" component={RoastLevelScreen} />
      <OnbStack.Screen name="SampleRoast" component={SampleRoastScreen} />
      <OnbStack.Screen name="NotificationHours" component={NotificationHoursScreen} />
      <OnbStack.Screen name="UsageAccess" component={UsageAccessScreen} />
      <OnbStack.Screen name="MonitoredApps" component={MonitoredAppsScreen} />
      <OnbStack.Screen name="FirstGoal" component={FirstGoalScreen} />
    </OnbStack.Navigator>
  );
}

function BootError() {
  const { bootError, refreshMe, signOut } = useSession();
  return (
    <Screen edges={['top', 'bottom']} contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <AppText variant="h1" style={{ marginBottom: 16 }}>
        Nie mogę wczytać Twojego konta
      </AppText>
      <ErrorState error={new Error(bootError ?? 'Unknown error')} onRetry={() => refreshMe().catch(() => undefined)} />
      <Button title="Wyloguj" variant="ghost" onPress={signOut} />
    </Screen>
  );
}

/** Auth stack → Onboarding stack → Main (tabs + stack screens), switched by session status. */
export function RootNavigator() {
  const { status, me, bootError } = useSession();
  const pushUnsub = useRef<(() => void) | null>(null);

  useEffect(() => () => pushUnsub.current?.(), []);

  // Register the FCM token on every signed-in start (accounts created before Firebase was set up never registered).
  const pushEnabled = status === 'ready' && me?.settings?.notificationsEnabled !== false;
  const userId = me?.profile.id;
  useEffect(() => {
    if (!pushEnabled || !userId) return;
    registerForPush().catch(() => undefined);
    return listenForTokenRefresh();
  }, [pushEnabled, userId]);

  const onReady = () => {
    if (pushUnsub.current) return;
    try {
      // lazily required: Firebase config (google-services.json) is still TODO
      const { registerPushTapRouting } = require('../features/push') as typeof import('../features/push');
      pushUnsub.current = registerPushTapRouting(navRef);
    } catch {
      /* push routing unavailable */
    }
  };

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <LoadingState />
      </View>
    );
  }

  return (
    // navigationInChildEnabled: mobile-features screens navigate to tab names (Social/Reports/ScreenTime) from stack screens
    <NavigationContainer ref={navRef} theme={navTheme} onReady={onReady} navigationInChildEnabled>
      {status === 'signedOut' ? (
        bootError ? <BootError /> : <AuthFlow />
      ) : status === 'onboarding' ? (
        <OnboardingFlow />
      ) : me ? (
        <MainStack />
      ) : null}
    </NavigationContainer>
  );
}
