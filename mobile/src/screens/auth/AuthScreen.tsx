import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../navigation/types';
import { useSession } from '../../state/session';
import { AppText, Field, Segmented } from '../../components/ui';
import { ErrorState } from '../../components/states';
import { spacing } from '../../theme';
import { OnboardingLayout } from '../onboarding/OnboardingLayout';

type Props = NativeStackScreenProps<AuthStackParamList, 'Auth'>;

/**
 * Step 2 – register / log in (spec §4). Email + password only.
 * TODO(spec §4): other login methods (Google, Apple, …) undecided.
 * TODO(spec §4/§21): minimum age / access to strong roasts undecided – no age gate implemented.
 */
export default function AuthScreen({ route }: Props) {
  const { login, register } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>(route.params?.mode ?? 'register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [touched, setTouched] = useState(false);

  const emailErr = touched && !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Podaj poprawny e-mail.' : null;
  const passErr = touched && !password ? 'Hasło jest wymagane.' : null;
  const userErr = touched && mode === 'register' && !username.trim() ? 'Wymyśl nazwę. Może być żenująca.' : null;

  const submit = async () => {
    setTouched(true);
    if (!/^\S+@\S+\.\S+$/.test(email.trim()) || !password || (mode === 'register' && !username.trim())) return;
    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') await login(email.trim(), password);
      else await register(email.trim(), password, username.trim());
      // navigation switches automatically (session status)
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <OnboardingLayout
      step={2}
      title={mode === 'register' ? 'Załóż konto' : 'Witaj z powrotem'}
      subtitle={mode === 'register' ? 'Żebyśmy wiedzieli, kogo roastować.' : 'Wymówki z poprzedniej sesji czekają.'}
      onNext={submit}
      nextLabel={mode === 'register' ? 'Rejestruję się' : 'Loguję się'}
      nextLoading={loading}
      error={error ? <ErrorState error={error} onRetry={submit} /> : null}>
      <Segmented
        options={[
          { value: 'register', label: 'Rejestracja' },
          { value: 'login', label: 'Logowanie' },
        ]}
        value={mode}
        onChange={setMode}
      />
      <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={emailErr} />
      <Field label="Hasło" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'login' ? 'password' : 'new-password'} error={passErr} />
      {mode === 'register' && <Field label="Nazwa użytkownika" value={username} onChangeText={setUsername} autoCapitalize="none" maxLength={30} error={userErr} />}
      <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>
        Inne metody logowania – wkrótce.
      </AppText>
    </OnboardingLayout>
  );
}
