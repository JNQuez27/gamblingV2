import React, { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  LayoutAnimation,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { Colors } from '@/constants/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';

// Text clamped to `lines` with a "Show more / Show less" toggle that appears
// only when the text actually overflows. An invisible full-length copy measures
// the real line count, so short notes never get a pointless toggle.
export default function ExpandableText({
  text,
  style,
  lines = 3,
  toggleColor = Colors.primaryDark,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  lines?: number;
  toggleColor?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const reduced = useReducedMotion();

  const toggle = () => {
    if (!reduced) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((v) => !v);
  };

  return (
    <View>
      <Text
        style={[style, styles.measure]}
        onTextLayout={(e) => setOverflows(e.nativeEvent.lines.length > lines)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {text}
      </Text>
      <Text style={style} numberOfLines={expanded ? undefined : lines}>
        {text}
      </Text>
      {overflows && (
        <Pressable
          onPress={toggle}
          hitSlop={8}
          style={styles.toggle}
          accessibilityRole="button"
          accessibilityLabel={expanded ? 'Show less' : 'Show more'}
        >
          <Text style={[styles.toggleText, { color: toggleColor }]}>{expanded ? 'Show less' : 'Show more'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  measure: { position: 'absolute', left: 0, right: 0, opacity: 0 },
  toggle: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 2 },
  toggleText: { fontSize: 13, fontWeight: '700' },
});
