import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { angleAt, createField, FIELD, presence, sizeFor, type FieldPoint } from '../motion/recordingField';

/**
 * The recording field, drawn with React Native's own views.
 *
 * Why not Skia: it is the better renderer and it was the earlier choice, but it drags Reanimated and
 * Worklets behind it - three native libraries whose C++ compile does not fit the free build tier. A field
 * that never reaches the phone is worth less than a humbler one that does. This version needs no new native
 * module, so it runs on the dev client already installed.
 *
 * How it stays smooth without a GPU canvas:
 *
 * - **Every dot's arc is precomputed once.** One rotation at the field's speed is sampled into a table of
 *   positions; each dot interpolates along that table from a single shared clock. The animation runs on the
 *   native driver, so the JS thread stays free while the app records and parses a transcript.
 * - **One dot per projection step.** 95 dots, halved from 190: the cloud still reads as a sphere, but each
 *   dot is now big enough to follow, and its size changes as the cloud turns.
 * - **Size is depth, frame by frame.** A dot is drawn at the front's size and scaled down by its own depth on
 *   that frame, so a dot at the back is visibly smaller than one in front. Older builds gave every dot one
 *   size — the average of its orbit — which is why the field read as flat.
 * - **One clock, 95 interpolations.** No per-frame `setValue`, no narrating re-render while it turns.
 * - **Depth as two layers.** Near dots sit in a brighter layer than far ones; that, plus per-dot size, is
 *   the 3D cue. Per-dot alpha would need a re-render every frame, which is what this avoids.
 * - **Colour is state, not animation.** Red while capturing, blue when quiet: one re-render per crossing.
 */

const SAMPLE_FPS = 30;
const CYCLE_SECONDS = (Math.PI * 2) / FIELD.speed;
const TILT = -0.28;

/** One rotation, sampled: the table every dot interpolates along. */
function buildTable(points: readonly FieldPoint[], size: number) {
  const frames = Math.round(CYCLE_SECONDS * SAMPLE_FPS);
  const centre = size / 2;
  const baseRadius = size * FIELD.baseRadius;
  const cosTilt = Math.cos(TILT);
  const sinTilt = Math.sin(TILT);

  const xs: number[][] = [];
  const ys: number[][] = [];
  const depths: number[][] = [];

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index] as FieldPoint;
    const rowX: number[] = [];
    const rowY: number[] = [];
    const rowDepth: number[] = [];

    for (let frame = 0; frame <= frames; frame += 1) {
      const seconds = frame / SAMPLE_FPS;
      /*
       * Every dot starts at its own angle, then turns at its own rate.
       *
       * Without the starting offset the dots share one phase: each moves at a slightly different speed, but at
       * any instant they sit on the same spoke, which reads as a rigid body turning rather than a cloud.
       * `point.phase` is spread evenly around the circle, so particle positions are staggered and no two travel
       * together.
       */
      const angle = angleAt(point, seconds);

      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const x1 = point.x * cos - point.z * sin;
      const z1 = point.x * sin + point.z * cos;
      const y1 = point.y * cosTilt - z1 * sinTilt;
      const z2 = point.y * sinTilt + z1 * cosTilt;
      const radius = point.jitter * baseRadius;

      rowX.push(centre + x1 * radius);
      rowY.push(centre + y1 * radius);
      rowDepth.push((z2 + 2) / 3);
    }

    xs.push(rowX);
    ys.push(rowY);
    depths.push(rowDepth);
  }

  return { frames, xs, ys, depths };
}

export interface RecordingFieldProps {
  /** 0..1, from the recorder. */
  level: number;
  paused?: boolean;
  size?: number;
}

export function RecordingField({ level, paused = false, size = 220 }: RecordingFieldProps) {
  const theme = useTheme();
  const t = useT();

  const points = useMemo(() => createField(7, FIELD.points), []);
  const table = useMemo(() => buildTable(points, size), [points, size]);

  const clock = useRef(new Animated.Value(0)).current;
  const presenceValue = useRef(new Animated.Value(0)).current;
  const lastLevel = useRef(0);
  const dim = useRef(new Animated.Value(1)).current;
  const loop = useRef<Animated.CompositeAnimation | null>(null);

  // Red while the voice is present, blue once the room is quiet - a state, so crossing it costs one render.
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(clock, {
        toValue: table.frames,
        duration: CYCLE_SECONDS * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.current = animation;
    animation.start();

    return () => {
      animation.stop();
      loop.current = null;
    };
  }, [clock, table.frames]);

  useEffect(() => {
    if (!paused) return;
    loop.current?.stop();
    Animated.timing(dim, { toValue: 0.3, duration: 220, useNativeDriver: true }).start();
    setCapturing(false);
  }, [paused, dim]);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, level));
    const rising = clamped >= lastLevel.current;
    lastLevel.current = clamped;

    /*
     * Parabolic at both ends: the level accelerates away from its previous value and eases into the new one,
     * in both directions. An ease-out-only curve starts at full speed, which is what made the swell look like
     * a value being set rather than a thing responding.
     */
    Animated.timing(presenceValue, {
      toValue: clamped,
      duration: rising ? FIELD.swell.attackMs : FIELD.swell.releaseMs,
      easing: Easing.inOut(Easing.poly(2)),
      useNativeDriver: true,
    }).start();

    if (!paused) setCapturing(presence(clamped) >= 0.5);
  }, [level, paused, presenceValue]);

  // The cloud grows with the voice: one transform for all 190 dots, driven natively.
  const cloudScale = presenceValue.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1 + FIELD.scaleGain],
  });

  const dots = useMemo(() => {
    // Light blue while there is a voice to listen to, accent blue when the room is quiet. Red stays on the
    // stop control, where "recording" is an action rather than a state.
    const colour = capturing ? theme.color.listening : theme.color.accent;
    // Every dot is laid out at the front's size; depth scales it down frame by frame. One base size keeps the
    // per-frame scale comparable between dots, which is what makes near-versus-far legible at a glance.
    const baseDiameter = FIELD.dotSize.near * 2;

    return points.map((point, index) => {
      const xs = table.xs[index] ?? [];
      const ys = table.ys[index] ?? [];
      const depths = table.depths[index] ?? [];
      const meanDepth = depths.length
        ? depths.reduce((total, depth) => total + depth, 0) / depths.length
        : 0.5;
      const inputRange = xs.map((_, frame) => frame);
      const diameter = baseDiameter * point.size;

      // Size follows depth on the frame being drawn, not on average. This is the 3D cue.
      const depthScale = clock.interpolate({
        inputRange,
        outputRange: depths.map((depth) => sizeFor(depth)),
        extrapolate: 'clamp' as const,
      });

      const translateX = clock.interpolate({ inputRange, outputRange: xs.map((x) => x - diameter / 2) });
      const translateY = clock.interpolate({ inputRange, outputRange: ys.map((y) => y - diameter / 2) });

      return {
        key: `${index}`,
        near: meanDepth > 0.5,
        style: {
          position: 'absolute' as const,
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          backgroundColor: colour,
        },
        // Position first, then size: with the scale first the translate is multiplied by it, which drags dots
        // toward the container's corner and is what made the swell look lopsided.
        transform: [{ translateX }, { translateY }, { scale: depthScale }],
      };
    });
  }, [points, table, clock, presenceValue, capturing, theme.color.accent, theme.color.recording]);

  const nearDots = dots.filter((dot) => dot.near);
  const farDots = dots.filter((dot) => !dot.near);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={paused ? t('checkin.paused') : t('checkin.a11y.waveform')}
      style={{ width: size, height: size, alignSelf: 'center' }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: dim }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: cloudScale }] }]}>
          {/* Far dots first, then near: that ordering is what makes the cloud read as a sphere. */}
          {farDots.map((dot) => (
            <Animated.View
              key={dot.key}
              style={[dot.style, { opacity: 0.55, transform: dot.transform }]}
            />
          ))}
          {nearDots.map((dot) => (
            <Animated.View key={dot.key} style={[dot.style, { transform: dot.transform }]} />
          ))}
        </Animated.View>
      </Animated.View>
    </View>
  );
}
