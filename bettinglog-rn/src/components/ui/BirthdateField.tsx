import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Colors } from '@/constants/colors';
import { todayKey, prettyDate, ageFromBirthdate } from '@/utils/date';

// Two boxes: the birthdate (opens the native Android date spinner, returns
// 'YYYY-MM-DD') and the age worked out from it (read-only).
export default function BirthdateField({
  value,
  onChange,
  disabled = false,
}: {
  value: string | null;
  onChange: (iso: string) => void;
  disabled?: boolean;
}) {
  const open = () => {
    const initial = value ? new Date(value) : new Date(2000, 0, 1);
    if (Platform.OS !== 'android') return; // Android-first; native spinner only
    DateTimePickerAndroid.open({
      value: initial,
      mode: 'date',
      maximumDate: new Date(),
      minimumDate: new Date(1920, 0, 1),
      onChange: (event, date) => {
        if (event.type === 'set' && date) onChange(todayKey(date));
      },
    });
  };

  const age = value ? ageFromBirthdate(value) : null;
  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={[styles.field, styles.date, disabled && styles.locked]}
        onPress={open}
        disabled={disabled}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityLabel={value ? `Birthdate ${prettyDate(value)}${disabled ? '' : '. Tap to change.'}` : 'Select your birthdate'}
      >
        <Text style={[styles.text, !value && styles.placeholder, disabled && styles.lockedText]}>
          {value ? prettyDate(value) : 'Select your birthdate'}
        </Text>
      </TouchableOpacity>
      <View style={[styles.field, styles.age, disabled && styles.locked]} accessibilityLabel={age != null ? `Age ${age}` : 'Age not set'}>
        <Text style={styles.ageLabel}>Age</Text>
        <Text style={[styles.text, age == null && styles.placeholder, disabled && styles.lockedText]}>{age ?? '-'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  field: {
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgCard,
  },
  date: { flex: 1 },
  age: { width: 92, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f4f7fa' },
  ageLabel: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  text: { fontSize: 15, color: Colors.text },
  placeholder: { color: Colors.textLight },
  locked: { backgroundColor: '#e3e8ee', borderColor: '#d5dbe3' },
  lockedText: { color: Colors.textMuted },
});
