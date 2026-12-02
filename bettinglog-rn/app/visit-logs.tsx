import React from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import BackHeader from '@/components/ui/BackHeader';
import GamblingVisitLogs from '@/components/visit-logs/GamblingVisitLogs';

// Dedicated screen for the full gambling visit history. Keeping the detailed,
// scrollable list here (instead of nested inside the Profile tab) avoids the
// cramped scroll-within-scroll and gives the filters room to breathe.
export default function VisitLogsScreen() {

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="Visit Logs" subtitle="Your gambling site history" />

      <View style={styles.content}>
        <GamblingVisitLogs />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  content: { flex: 1 },
});
