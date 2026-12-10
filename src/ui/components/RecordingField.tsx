import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { createField, FIELD, projectField, type FieldPoint, type ProjectedDot } from '../motion/recordingField';

/**
 * The recording field: points on a sphere, turning, each dot on its own beat, growing with the voice and
 * red while the voice is present.
 *
 * Why it is shaped this way:
 *
 * - **One loop, on the UI thread.** `useFrameCallback` advances a clock; everything else is derived from it
 *   inside `useDerivedValue`. Nothing calls `setState` per frame, so a busy JS thread - parsing a
 *   transcript, writing to SQLite - cannot stutter the thing the person is watching while they talk.
 * - **Six paths, not 190 components.** Dots are added to a few `SkPath`s per frame; the screen renders a
 *   fixed six nodes whatever the dot count. Depth is carried by size and by two opacity bands.
 * - **The maths is the tested module, not a copy.** `projectField` carries `'worklet'` directives so the
 *   same function that the tests pin runs on the UI thread.
 */

const NEAR = 0.55;
const OPACITY = { far: 0.34, near: 0.82 };

export interface RecordingFieldProps {
  /** 0..1, straight from the recorder. Updates a few times a second; smoothed here per frame. */
  level: number;
  paused?: boolean;
  /** Square edge, in points. */
  size?: number;
}

export function RecordingField({ level, paused = false, size = 220 }: RecordingFieldProps) {
  const theme = useTheme();
  const t = useT();

  // Seeded, so the field is the same every time the sheet opens rather than reshuffling per mount.
  const points = useMemo<FieldPoint[]>(() => createField(7, FIELD.points), []);

  const clock = useSharedValue(0);
  const target = useSharedValue(0);
  const pausedFlag = useSharedValue(paused ? 1 : 0);
  const smoothed = useSharedValue(0);

  useEffect(() => {
    target.value = Math.max(0, Math.min(1, level));
  }, [level, target]);

  useEffect(() => {
    pausedFlag.value = paused ? 1 : 0;
  }, [paused, pausedFlag]);

  useFrameCallback((frame) => {
    'worklet';
    clock.value = (frame.timeSinceFirstFrame ?? 0) / 1000;
  });

  const shapes = useDerivedValue(() => {
    'worklet';
    const isPaused = pausedFlag.value === 1;
    const wanted = isPaused ? 0 : target.value;

    // Asymmetric smoothing, same constants as the model: quick to swell, slow to settle.
    const rate = wanted > smoothed.value ? FIELD.smoothing.attack : FIELD.smoothing.release;
    smoothed.value += (wanted - smoothed.value) * rate;

    const dots: ProjectedDot[] = projectField(points, {
      width: size,
      height: size,
      time: clock.value,
      yaw: clock.value * 0.55,
      tilt: -0.28,
      level: smoothed.value,
      paused: isPaused,
    });

    // Skia v2 builds paths through a builder; SkPath itself is immutable now.
    const farQuiet = Skia.PathBuilder.Make();
    const nearQuiet = Skia.PathBuilder.Make();
    const farLoud = Skia.PathBuilder.Make();
    const nearLoud = Skia.PathBuilder.Make();

    for (let index = 0; index < dots.length; index += 1) {
      const dot = dots[index] as ProjectedDot;
      const near = dot.depth > NEAR;
      const loud = dot.presence > 0.5;
      const path = loud ? (near ? nearLoud : farLoud) : near ? nearQuiet : farQuiet;
      path.addCircle(dot.x, dot.y, Math.max(0.6, dot.radius));
    }

    return {
      farQuiet: farQuiet.detach(),
      nearQuiet: nearQuiet.detach(),
      farLoud: farLoud.detach(),
      nearLoud: nearLoud.detach(),
    };
  }, [points, size, clock, target, pausedFlag, smoothed]);

  const farQuiet = useDerivedValue(() => shapes.value.farQuiet);
  const nearQuiet = useDerivedValue(() => shapes.value.nearQuiet);
  const farLoud = useDerivedValue(() => shapes.value.farLoud);
  const nearLoud = useDerivedValue(() => shapes.value.nearLoud);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={paused ? t('checkin.paused') : t('checkin.a11y.waveform')}
      style={{ width: size, height: size, alignSelf: 'center' }}
    >
      <Canvas style={{ width: size, height: size }}>
        {/* Far dots first: without this a far dot can paint over a near one and the sphere flattens. */}
        <Path path={farQuiet} color={theme.color.accent} opacity={OPACITY.far} />
        <Path path={farLoud} color={theme.color.recording} opacity={OPACITY.far} />
        <Path path={nearQuiet} color={theme.color.accent} opacity={OPACITY.near} />
        <Path path={nearLoud} color={theme.color.recording} opacity={OPACITY.near} />
      </Canvas>
    </View>
  );
}
