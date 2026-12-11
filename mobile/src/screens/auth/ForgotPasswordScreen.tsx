import React, { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../navigation/types';
import { useSession } from '../../state/session';
import { isRetryableError } from '../../api/client';
import { AppText, Button, Field, Screen } from '../../components/ui';
import { ErrorState } from '../../components/states';
import { spacing } from '../../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const MIN_PASSWORD_LENGTH = 8;
const RESEND_COOLDOWN_S = 60;

/**
 * "Nie pamiętam hasła": e-mail → 6-digit code from the mail + new password → signed in.
 * The server never says whether the e-mail has an account, so step 2 always opens after sending.
 */
export default function ForgotPasswordScreen({ route, navigation }: Props) {
  const { requestPasswordReset, confirmPasswordReset } = useSession();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const emailErr = !EMAIL_RE.test(email.trim()) ? 'Podaj poprawny e-mail.' : null;
  const codeErr = !/^\d{6}$/.test(code) ? 'Kod ma 6 cyfr.' : null;
  const passErr = password.length < MIN_PASSWORD_LENGTH ? `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków.` : null;
  const pass2Err = password2 !== password ? 'Hasła się różnią.' : null;

  const sendCode = async () => {
    setTouched(true);
    if (emailErr) return;
    setLoading(true);
    setError(null);
    try {
      await requestPasswordReset(email.trim());
      setStep('code');
      setTouched(false);
      setCooldown(RESEND_COOLDOWN_S);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  const confirm = async () => {
    setTouched(true);
    if (codeErr || passErr || pass2Err) return;
    setLoading(true);
    setError(null);
    try {
      await confirmPasswordReset(email.trim(), code, password);
      // signed in – navigation switches automatically (session status)
    } catch (e) {
      setError(e);
      setLoading(false);
    }
  };

  const errorBox = error ? <ErrorState error={error} compact onRetry={isRetryableError(error) ? (step === 'email' ? sendCode : confirm) : undefined} /> : null;

  return (
    <Screen edges={['top', 'bottom']}>
      <AppText variant="h1" accessibilityRole="header">
        {step === 'email' ? 'Nie pamiętasz hasła?' : 'Sprawdź skrzynkę'}
      </AppText>
      {step === 'email' ? (
        <>
          <AppText dim style={{ marginTop: spacing.xs, marginBottom: spacing.md }}>
            Zdarza się najlepszym. Podaj e-mail konta – wyślemy kod do ustawienia nowego hasła.
          </AppText>
          <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={touched ? emailErr : null} />
          {errorBox}
          <Button title="Wyślij kod" onPress={sendCode} loading={loading} style={{ marginTop: spacing.lg }} />
        </>
      ) : (
        <>
          <AppText dim style={{ marginTop: spacing.xs, marginBottom: spacing.md }}>
            {`Jeśli na ${email.trim()} jest konto, właśnie poleciał tam 6-cyfrowy kod (ważny 15 minut). Nie widzisz? Zajrzyj do spamu.`}
          </AppText>
          <Field
            label="Kod z e-maila"
            value={code}
            onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            error={touched ? codeErr : null}
          />
          <Field label="Nowe hasło" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" error={touched ? passErr : null} />
          <Field label="Powtórz nowe hasło" value={password2} onChangeText={setPassword2} secureTextEntry autoComplete="new-password" error={touched ? pass2Err : null} />
          {errorBox}
          <Button title="Zmień hasło i zaloguj" onPress={confirm} loading={loading} style={{ marginTop: spacing.lg }} />
          <Button
            title={cooldown > 0 ? `Wyślij kod ponownie (${cooldown} s)` : 'Wyślij kod ponownie'}
            variant="ghost"
            disabled={cooldown > 0 || loading}
            onPress={sendCode}
          />
          <Button
            title="Zmień e-mail"
            variant="ghost"
            onPress={() => {
              setStep('email');
              setError(null);
              setTouched(false);
            }}
          />
        </>
      )}
      <Button title="Wróć do logowania" variant="ghost" onPress={() => navigation.goBack()} />
    </Screen>
  );
}
