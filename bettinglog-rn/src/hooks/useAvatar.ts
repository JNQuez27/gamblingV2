import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';

// The user's profile photo, kept on this phone: picked from the gallery
// (system photo picker - no storage/camera permission), copied into the app's
// own folder, and its path saved per account. Not uploaded anywhere.
// Every mounted screen using it (Profile, Edit Profile) updates together.
const listeners = new Set<(key: string, uri: string | null) => void>();
const publish = (key: string, uri: string | null) => listeners.forEach((l) => l(key, uri));

export function useAvatar(userId?: string) {
  const key = `avatar:v1:${userId ?? 'anon'}`;
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    const l = (k: string, u: string | null) => k === key && setUri(u);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [key]);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(key)
      .then(async (saved) => {
        if (!saved) return;
        const info = await FileSystem.getInfoAsync(saved);
        if (alive && info.exists) setUri(saved);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);

  // Returns true if a new photo was set.
  const pick = useCallback(async (): Promise<boolean> => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (res.canceled || !res.assets?.[0]) return false;
    // New file name each time so the Image cache never shows the old photo.
    const dest = `${FileSystem.documentDirectory}avatar-${userId ?? 'anon'}-${Date.now()}.jpg`;
    await FileSystem.copyAsync({ from: res.assets[0].uri, to: dest });
    if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    await AsyncStorage.setItem(key, dest);
    publish(key, dest);
    return true;
  }, [key, uri, userId]);

  const remove = useCallback(async () => {
    if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    await AsyncStorage.removeItem(key).catch(() => {});
    publish(key, null);
  }, [key, uri]);

  return { uri, pick, remove };
}
