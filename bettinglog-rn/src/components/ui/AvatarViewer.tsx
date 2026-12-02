import React, { useEffect, useRef } from 'react';
import { Modal, View, Text, Image, Pressable, StyleSheet, Animated, Easing } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '@/constants/colors';
import { IconX } from '@/components/ui/icons';

// Full-screen profile photo view (like social apps): the screen behind is
// blurred and dimmed, the photo pops in large, with Change / Remove actions.
// Tap outside or the X to close.
export default function AvatarViewer({
  visible,
  onClose,
  uri,
  initial,
  onChange,
  onRemove,
}: {
  visible: boolean;
  onClose: () => void;
  uri: string | null;
  initial: string;
  onChange: () => void;
  onRemove: () => void;
}) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return;
    pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: 220, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [visible, pop]);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <BlurView intensity={60} tint="dark" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
      <View style={styles.dim} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close photo" accessibilityRole="button" />

      <View style={styles.center} pointerEvents="box-none">
        <Animated.View style={{ opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
          {uri ? (
            <Image source={{ uri }} style={styles.photo} accessibilityLabel="Your profile photo" />
          ) : (
            <LinearGradient colors={[Colors.primary, Colors.secondary]} style={styles.photo} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
              <Text style={styles.initial}>{initial}</Text>
            </LinearGradient>
          )}
        </Animated.View>

        <Pressable
          onPress={onChange}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>{uri ? 'Change profile photo' : 'Add profile photo'}</Text>
        </Pressable>
        {uri && (
          <Pressable onPress={onRemove} style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]} accessibilityRole="button">
            <Text style={styles.ghostText}>Remove photo</Text>
          </Pressable>
        )}
      </View>

      <Pressable
        onPress={onClose}
        style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel="Close"
      >
        <IconX size={20} color={Colors.white} />
      </Pressable>
    </Modal>
  );
}

const SIZE = 240;
const styles = StyleSheet.create({
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,22,32,0.45)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  photo: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  initial: { color: Colors.white, fontSize: 96, fontWeight: '700' },
  primaryBtn: { minHeight: 48, paddingHorizontal: 24, borderRadius: 24, backgroundColor: Colors.white, justifyContent: 'center' },
  primaryText: { fontSize: 15, fontWeight: '700', color: Colors.primaryDark },
  ghostBtn: { minHeight: 44, paddingHorizontal: 20, borderRadius: 22, justifyContent: 'center' },
  ghostText: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.9)' },
  pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
  close: {
    position: 'absolute',
    top: 52,
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
