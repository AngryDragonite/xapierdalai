import React, { useState } from 'react';
import { useSession } from '../../state/session';
import { ErrorState } from '../../components/states';
import { GoalEditorForm } from '../goals/GoalEditorForm';
import { OnboardingLayout } from './OnboardingLayout';

/** Step 10 – first goal (reuses the goal editor) → step 11: mark onboarding completed → dashboard. */
export default function FirstGoalScreen() {
  const { updateProfile } = useSession();
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const finish = async () => {
    setFinishing(true);
    setError(null);
    try {
      await updateProfile({ onboardingCompleted: true }); // navigator switches to the dashboard
    } catch (e) {
      setError(e);
      setFinishing(false);
    }
  };

  return (
    <OnboardingLayout
      step={10}
      title="Pierwszy cel"
      subtitle="Coś małego. Nie zaczynaj od maratonu, zacznij od wstania z kanapy."
      onSkip={finishing ? undefined : finish}
      skipLabel="Pomiń – dodam później"
      error={error ? <ErrorState error={error} onRetry={finish} /> : null}>
      <GoalEditorForm submitLabel="Zapisz i przejdź do dashboardu" onSaved={finish} />
    </OnboardingLayout>
  );
}
