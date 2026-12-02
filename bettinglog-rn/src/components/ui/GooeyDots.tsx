// Gooey (metaball) page dots for a horizontal pager. The active dot is a big
// blob that grows a sticky neck toward the next dot, slides over, and snaps
// off behind it - like two drops of liquid. Its colour blends between the
// pages' colours as you swipe. Driven by the pager's scroll offset, so it
// follows the finger exactly; only this small component re-renders per frame.
import React, { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, type Animated } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const r = 3.5; // resting dot radius
const R = 6.5; // active blob radius
const STEP = 16; // distance between dot centres

type Pt = [number, number];
const vec = (c: Pt, a: number, len: number): Pt => [c[0] + len * Math.cos(a), c[1] + len * Math.sin(a)];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const p = (q: Pt) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`;

// Bridge shape between two circles (classic metaball construction): two
// bezier curves hugging both circles, which thins into a neck as they part
// and disappears once they're too far apart.
function metaball(r1: number, r2: number, c1: Pt, c2: Pt, handle = 2.4, v = 0.5): string {
  const d = dist(c1, c2);
  if (d > r1 + r2 * 2.5 || d <= Math.abs(r1 - r2)) return '';
  const u1 = d < r1 + r2 ? Math.acos((r1 * r1 + d * d - r2 * r2) / (2 * r1 * d)) : 0;
  const u2 = d < r1 + r2 ? Math.acos((r2 * r2 + d * d - r1 * r1) / (2 * r2 * d)) : 0;
  const between = Math.atan2(c2[1] - c1[1], c2[0] - c1[0]);
  const spread = Math.acos((r1 - r2) / d);
  const a1 = between + u1 + (spread - u1) * v;
  const a2 = between - u1 - (spread - u1) * v;
  const a3 = between + Math.PI - u2 - (Math.PI - u2 - spread) * v;
  const a4 = between - Math.PI + u2 + (Math.PI - u2 - spread) * v;
  const p1 = vec(c1, a1, r1);
  const p2 = vec(c1, a2, r1);
  const p3 = vec(c2, a3, r2);
  const p4 = vec(c2, a4, r2);
  const k = Math.min(v * handle, dist(p1, p3) / (r1 + r2)) * Math.min(1, (d * 2) / (r1 + r2));
  const h1 = vec(p1, a1 - Math.PI / 2, r1 * k);
  const h2 = vec(p2, a2 + Math.PI / 2, r1 * k);
  const h3 = vec(p3, a3 + Math.PI / 2, r2 * k);
  const h4 = vec(p4, a4 - Math.PI / 2, r2 * k);
  return `M ${p(p1)} C ${p(h1)} ${p(h3)} ${p(p3)} A ${r2} ${r2} 0 0 0 ${p(p4)} C ${p(h4)} ${p(h2)} ${p(p2)} Z`;
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

// '#rrggbb' blend; a=0 → c1, a=1 → c2.
function mix(c1: string, c2: string, a: number): string {
  const n1 = parseInt(c1.slice(1), 16);
  const n2 = parseInt(c2.slice(1), 16);
  const ch = (s: number) => Math.round(((n1 >> s) & 255) * (1 - a) + ((n2 >> s) & 255) * a);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

export default function GooeyDots({
  scrollX,
  pageWidth,
  colors,
  onPressDot,
  labelFor,
}: {
  scrollX: Animated.Value;
  pageWidth: number;
  /** One '#rrggbb' colour per page. */
  colors: string[];
  onPressDot: (i: number) => void;
  labelFor: (i: number) => string;
}) {
  const count = colors.length;
  const [pos, setPos] = useState(0);
  useEffect(() => {
    const id = scrollX.addListener(({ value }) => setPos(value / pageWidth));
    return () => scrollX.removeListener(id);
  }, [scrollX, pageWidth]);

  const f = Math.min(Math.max(pos, 0), count - 1);
  const k = Math.min(Math.floor(f), count - 1);
  const t = k < count - 1 ? f - k : 0;
  const cy = R + 1;
  const x = (i: number) => R + i * STEP;
  const color = k < count - 1 ? mix(colors[k], colors[k + 1], t) : colors[k];
  const blob: Pt = [x(k) + (k < count - 1 ? (x(k + 1) - x(k)) * ease(t) : 0), cy];

  const width = R * 2 + (count - 1) * STEP;
  const height = R * 2 + 2;
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height}>
        {colors.map((_, i) => (
          <Circle key={i} cx={x(i)} cy={cy} r={r} fill={color} />
        ))}
        <Circle cx={blob[0]} cy={cy} r={R} fill={color} />
        <Path d={metaball(R, r, blob, [x(k), cy])} fill={color} />
        {k < count - 1 && <Path d={metaball(R, r, blob, [x(k + 1), cy])} fill={color} />}
      </Svg>
      {/* Invisible tap targets over each dot */}
      {colors.map((_, i) => (
        <Pressable
          key={i}
          onPress={() => onPressDot(i)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={labelFor(i)}
          style={[styles.hit, { left: x(i) - STEP / 2, width: STEP, height }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { position: 'absolute', top: 0 },
});
