import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../navigation/types';
import { useSession } from '../../state/session';
import { isRetryableError } from '../../api/client';
import { ADULT_AGE, MINOR_MAX_ROAST_LEVEL, MIN_REGISTRATION_AGE, type Gender } from '../../shared';
import { AppText, Button, Field, Segmented } from '../../components/ui';
import { ErrorState } from '../../components/states';
import { colors, spacing } from '../../theme';
import { OnboardingLayout } from '../onboarding/OnboardingLayout';

type Props = NativeStackScreenProps<AuthStackParamList, 'Auth'>;

/** mirrors backend rules (users.constants / auth.constants) so typical mistakes never reach the server */
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,24}$/;
const MIN_PASSWORD_LENGTH = 8;
const EMAIL_RE = /^\S+@\S+\.\S+$/;

/**
 * Step 2 – register / log in (spec §4). Email + password only; registration asks for age (only the number):
 * under 16 → no account, 16–17 → censorship forced on and roast level max 2. Gender is only used for Polish
 * grammatical forms in AI texts (zrobiłeś / zrobiłaś).
 * TODO(spec §4): other login methods (Google, Apple, …) undecided.
 */
export default function AuthScreen({ route, navigation }: Props) {
  const { login, register } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>(route.params?.mode ?? 'register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [ageText, setAgeText] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [touched, setTouched] = useState(false);

  const isRegister = mode === 'register';
  const age = /^\d{1,3}$/.test(ageText) ? Number(ageText) : null;

  const emailErr = !EMAIL_RE.test(email.trim()) ? 'Podaj poprawny e-mail.' : null;
  const passErr = !password
    ? 'Hasło jest wymagane.'
    : isRegister && password.length < MIN_PASSWORD_LENGTH
      ? `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków.`
      : null;
  const userErr = !isRegister
    ? null
    : !username.trim()
      ? 'Wymyśl nazwę. Może być żenująca.'
      : !USERNAME_RE.test(username.trim())
        ? 'Nazwa: 3–24 znaki, tylko litery bez polskich znaków, cyfry, _ i kropka.'
        : null;
  const ageErr = !isRegister
    ? null
    : age === null || age < 1 || age > 120
      ? 'Podaj swój wiek.'
      : age < MIN_REGISTRATION_AGE
        ? `Konto można założyć od ${MIN_REGISTRATION_AGE}. roku życia. Wróć, jak podrośniesz – wymówki poczekają.`
        : null;
  const genderErr = isRegister && !gender ? 'Wybierz, jak mamy się do Ciebie zwracać.' : null;

  const submit = async () => {
    setTouched(true);
    if (emailErr || passErr || userErr || ageErr || genderErr) return;
    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') await login(email.trim(), password);
      else await register(email.trim(), password, username.trim(), age as number, gender as Gender);
      // navigation switches automatically (session status)
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (m: 'login' | 'register') => {
    setMode(m);
    setError(null);
    setTouched(false);
  };

  return (
    <OnboardingLayout
      step={2}
      title={isRegister ? 'Załóż konto' : 'Witaj z powrotem'}
      subtitle={isRegister ? 'Żebyśmy wiedzieli, kogo roastować.' : 'Wymówki z poprzedniej sesji czekają.'}
      onNext={submit}
      nextLabel={isRegister ? 'Rejestruję się' : 'Loguję się'}
      nextLoading={loading}
      error={error ? <ErrorState error={error} compact onRetry={isRetryableError(error) ? submit : undefined} /> : null}>
      <Segmented
        options={[
          { value: 'register', label: 'Rejestracja' },
          { value: 'login', label: 'Logowanie' },
        ]}
        value={mode}
        onChange={switchMode}
      />
      <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={touched ? emailErr : null} />
      <Field label="Hasło" value={password} onChangeText={setPassword} secureTextEntry autoComplete={isRegister ? 'new-password' : 'password'} error={touched ? passErr : null} />
      {isRegister && (
        <>
          <Field label="Nazwa użytkownika" value={username} onChangeText={setUsername} autoCapitalize="none" maxLength={24} error={touched ? userErr : null} />
          <Field
            label="Wiek"
            value={ageText}
            onChangeText={t => setAgeText(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            maxLength={3}
            placeholder="np. 24"
            error={touched ? ageErr : null}
          />
          {age !== null && age >= MIN_REGISTRATION_AGE && age < ADULT_AGE ? (
            <AppText variant="caption" dim>
              Do 18. roku życia przekleństwa są wygwiazdkowane, a najwyższy poziom roastu to {MINOR_MAX_ROAST_LEVEL}.
            </AppText>
          ) : null}
          <AppText variant="caption" style={{ marginTop: spacing.sm }}>
            Jak mamy się do Ciebie zwracać?
          </AppText>
          <Segmented<Gender | ''>
            options={[
              { value: 'MALE', label: 'Zrobiłeś' },
              { value: 'FEMALE', label: 'Zrobiłaś' },
              { value: 'OTHER', label: 'Nie podaję' },
            ]}
            value={gender}
            onChange={setGender}
          />
          {touched && genderErr ? (
            <AppText variant="caption" style={{ color: colors.danger }}>
              {genderErr}
            </AppText>
          ) : (
            <AppText variant="caption" dim>
              Tylko do odmiany słów w tekstach postaci.
            </AppText>
          )}
        </>
      )}
      {!isRegister && (
        <Button
          title="Nie pamiętam hasła"
          variant="ghost"
          small
          onPress={() => navigation.navigate('ForgotPassword', { email: email.trim() || undefined })}
          style={{ alignSelf: 'flex-start' }}
        />
      )}
      <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>
        Inne metody logowania – wkrótce.
      </AppText>
    </OnboardingLayout>
  );
}
