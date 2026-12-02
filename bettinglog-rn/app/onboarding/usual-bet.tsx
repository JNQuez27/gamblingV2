import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/colors';
import Mascot from '@/components/ui/Mascot';
import BaseBetForm from '@/components/ui/BaseBetForm';
import OnboardingScaffold, { OnboardingCTA } from '@/components/onboarding/OnboardingScaffold';
import { getBaseBet, setBaseBet, type BaseBet } from '@/services/baseBet';

// Step 5 - the user's usual bet, which sets the base gambling amount the
// nudges use. Skippable (nudges then use a general PH figure).
export default function UsualBetScreen() {
  const router = useRouter();
  const [draft, setDraft] = useState<Partial<BaseBet>>({});
  useEffect(() => {
    getBaseBet().then((b) => b && setDraft(b));
  }, []);
  const done = draft.amount != null && draft.times != null;

  const onContinue = async () => {
    if (done) await setBaseBet(draft as BaseBet).catch(() => {});
    router.push('/onboarding/baseline');
  };

  return (
    <OnboardingScaffold
      step={5}
      title="Your usual bet"
      subtitle="Two quick questions, no judgement. When a gambling app or site opens, your nudge will show what this money really means."
      illustration={
        <View style={styles.mascotCircle}>
          <Mascot size={84} />
        </View>
      }
      footer={<OnboardingCTA label={done ? 'Continue' : 'Skip for now'} onPress={onContinue} />}
    >
      <BaseBetForm value={draft} onChange={setDraft} />
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({
  mascotCircle: { width: 120, height: 120, borderRadius: 60, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
});
