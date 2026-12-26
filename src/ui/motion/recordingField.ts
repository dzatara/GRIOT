/**
 * The recording field, as arithmetic rather than drawing.
 *
 * Kept renderer-free on purpose: whether the dots are drawn by Skia, one SVG path or plain Views, the
 * questions that decide whether the animation reads well are the same, and they are worth testing without
 * a GPU in the loop.
 *
 * Every number exists for a reason:
 *
 * - **Fibonacci sphere.** Even spacing without pole clustering is what makes a slow rotation read as a
 *   sphere rather than a ball of dots.
 * - **Per-particle randomness.** Each dot gets its own spin rate, size, response to the voice and drift.
 *   A field where all of them swell in unison looks like one object breathing; a field where each moves on
 *   its own looks alive. Seeded, so "random" is still reproducible in a test.
 * - **Asymmetric smoothing.** Quick to swell, slow to settle. A symmetric filter is laggy on the way up and
 *   twitchy on the way down.
 * - **A fifth of the level as scale.** A larger gain reads as broken rather than responsive.
 *
 * The functions carry `'worklet'` directives because the Skia route calls them from the UI thread; the
 * directive is inert everywhere else, including under Jest.
 */

export interface FieldPoint {
  x: number;
  y: number;
  z: number;
  /** Offset so the swell travels through the cloud instead of pulsing in unison. */
  phase: number;
  /** How much of the shared rotation this dot takes: 0.7–1.5, so the cloud shears as it turns. */
  spin: number;
  /** Its own distance from the centre: 0.82–1.18. */
  jitter: number;
  /** Its own sensitivity to the voice: 0.5–1.7. */
  gain: number;
  /** Its own drawn size: 0.7–1.35. Sizes are random, not a function of depth alone. */
  size: number;
  /** Slow independent drift, radians per second at 60fps. */
  drift: number;
}

export interface ProjectedDot {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  /** 0 far .. 1 near: used for sorting and for the halo decision. */
  depth: number;
  /** 0 = quiet (blue) .. 1 = capturing (red). Carried per dot so colour can vary with its own gain. */
  presence: number;
}

export interface FieldParams {
  width: number;
  height: number;
  /** Seconds since the field started: rotation is derived from time, not from a frame counter. */
  time: number;
  yaw: number;
  tilt: number;
  level: number;
  paused: boolean;
}

export const FIELD = {
  /** Radians per second for a dot with spin 1: the base rate every dot scales by its own factor. */
  speed: 0.55,
  /**
   * Halved from 190 on request: at 95 the cloud still reads as a sphere but the eye can follow individual
   * dots, and each one is doing visible work instead of crowding its neighbours.
   */
  points: 95,
  /** How much the cloud grows for a full voice: this is the reaction the eye is meant to notice. */
  scaleGain: 0.45,
  baseRadius: 0.2,
  focal: 0.42,
  dotSize: { near: 1.9, far: 0.75 },
  levelGainOnSize: 1,
  /**
   * Depth to size. A dot nearer the viewer is drawn larger than one further away — the cue that makes the
   * cloud read as a volume rather than a flat spiral of dots. `far` is the ratio a dot at the back gets.
   */
  perspectiveSize: { near: 1, far: 0.42 },
  haloFrom: 0.78,
  swellGain: 0.05,
  /**
   * The scatter law. A dot is pushed outward by the voice and pulled back by a force it cannot see:
   * `push` caps how far it may go, `decay` how fast the pull wins, `frequency` how many bounces fit in
   * one of its own cycles, and `bounce` how far past rest it swings on the way back.
   */
  spring: { push: 0.28, decay: 2.4, frequency: 1.6, bounce: 0.3 },
  smoothing: { attack: 0.35, release: 0.06 },
  /**
   * The swell's timing.
   *
   * Parabolic at both ends, not one: the cloud accelerates away from rest and eases into its new size, and it
   * does the same on the way back. An ease-out-only curve starts stopped and stops stopped, which reads as a
   * machine changing a value - and an overshoot reads as a bounce that was never asked for.
   */
  swell: { attackMs: 240, releaseMs: 420 },
  /** Below quietLevel the field is blue; above loudLevel it is red; between, it blends. */
  presence: { quiet: 0.06, loud: 0.2 },
  randomness: { spin: [0.7, 1.5], jitter: [0.82, 1.18], gain: [0.5, 1.7], drift: [-0.35, 0.35], size: [0.7, 1.35] },
} as const;

/** mulberry32: small, fast, and reproducible - a test can rebuild the same field from the same seed. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh field: even spacing on the sphere, then each dot's own temperament. */
export function createField(seed = 1, count: number = FIELD.points): FieldPoint[] {
  'worklet';
  const next = random(seed);
  const points: FieldPoint[] = [];
  const [spinLow, spinHigh] = FIELD.randomness.spin;
  const [jitterLow, jitterHigh] = FIELD.randomness.jitter;
  const [gainLow, gainHigh] = FIELD.randomness.gain;
  const [driftLow, driftHigh] = FIELD.randomness.drift;
  const [sizeLow, sizeHigh] = FIELD.randomness.size;

  for (let index = 0; index < count; index += 1) {
    const y = 1 - (index / Math.max(1, count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = index * Math.PI * (3 - Math.sqrt(5));

    points.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
      phase: theta + next() * Math.PI * 2,
      spin: spinLow + next() * (spinHigh - spinLow),
      jitter: jitterLow + next() * (jitterHigh - jitterLow),
      gain: gainLow + next() * (gainHigh - gainLow),
      drift: driftLow + next() * (driftHigh - driftLow),
      size: sizeLow + next() * (sizeHigh - sizeLow),
    });
  }

  return points;
}

/** Level smoothing that is quicker on the way up than on the way down. */
export function createLevelSmoother(
  smoothing: { attack: number; release: number } = FIELD.smoothing,
  initial = 0,
) {
  let level = initial;
  return {
    get value() {
      return level;
    },
    step(target: number): number {
      const clamped = Math.max(0, Math.min(1, target));
      const rate = clamped > level ? smoothing.attack : smoothing.release;
      level += (clamped - level) * rate;
      return level;
    },
  };
}

/**
 * A dot's rotation angle at a moment, in radians.
 *
 * Three terms, and each one is there because its absence was visible: a starting offset so the dots are not
 * all on the same spoke; the dot's own rate so the cloud shears as it turns; and a slow drift so the pattern
 * never repeats exactly.
 */
export function angleAt(point: FieldPoint, seconds: number, speed: number = FIELD.speed): number {
  'worklet';
  return point.phase + seconds * speed * point.spin + point.drift * seconds;
}

/** How loud the take is, 0..1, from its RMS sample value. Used to decide whether a capture is worth sending. */
export function levelFromRms(rms: number, fullScale = 32767): number {
  return Math.max(0, Math.min(1, rms / (fullScale * 0.12)));
}

/** How much the cloud grows for a given level. */
export function scaleFor(level: number): number {
  'worklet';
  return 1 + Math.max(0, Math.min(1, level)) * FIELD.scaleGain;
}

/**
 * The size ratio for a dot at a given depth, 0 (back) .. 1 (front).
 *
 * This is the depth cue. A dot at the back is drawn at `far` of the size of one at the front, and the ratio
 * moves with the dot as it turns: a constant size per dot, averaged over its orbit, is what made the cloud
 * read flat.
 */
export function sizeFor(depth: number): number {
  'worklet';
  const { near, far } = FIELD.perspectiveSize;
  const clamped = Math.max(0, Math.min(1, depth));
  return far + clamped * (near - far);
}

/**
 * How "capturing" the field looks, 0..1, for colour.
 *
 * The dots are red while the voice is present and settle to blue when the room goes quiet - the reverse of
 * an alarm. Linking the colour to a dot's own gain means the change sweeps through the cloud rather than
 * flipping it whole.
 */
export function presence(level: number): number {
  'worklet';
  const { quiet, loud } = FIELD.presence;
  const clamped = Math.max(0, Math.min(1, level));
  if (clamped <= quiet) return 0;
  if (clamped >= loud) return 1;
  return (clamped - quiet) / (loud - quiet);
}

/**
 * How far this dot is pushed from rest on this frame, in units of the cloud's radius.
 *
 * The voice pushes outward; a force the dot cannot see pulls it back. The envelope means the pull always
 * wins in the end - a dot may overshoot rest by `bounce` but can never travel further than `push`, so the
 * cloud scatters without dissolving. Each dot runs the cycle on its own clock, which is what makes the
 * scatter read as organic rather than as one spring shared by the whole cloud.
 */
export function scatterFor(level: number, point: FieldPoint, time: number): number {
  'worklet';
  const { push, decay, frequency, bounce } = FIELD.spring;
  const drive = Math.max(0, Math.min(1, level)) * point.gain;
  if (drive <= 0) return 0;
  // Its own beat, wrapped so the bounce repeats while the voice holds.
  const beat = (time * point.spin + point.phase) % 1;
  // A damped spring, not a fade-in: the dot overshoots its resting displacement and swings back through
  // it, which is what reads as a bounce. Clamped to `1 + bounce`, so however hard the voice pushes, the
  // dot stays inside the frame it is drawn in.
  const omega = Math.PI * 2 * frequency;
  const response =
    1 - Math.exp(-decay * beat) * (Math.cos(omega * beat) + (decay / omega) * Math.sin(omega * beat));
  const caged = Math.min(Math.max(response, 0), 1 + bounce);
  return drive * push * caged;
}

/** Projects the cloud for one frame, sorted far to near. */
export function projectField(points: readonly FieldPoint[], params: FieldParams): ProjectedDot[] {
  'worklet';
  const { width, height, yaw, tilt, paused, time } = params;
  const level = paused ? 0 : Math.max(0, Math.min(1, params.level));

  const cx = width / 2;
  const cy = height / 2;
  const focal = Math.min(width, height) * FIELD.focal;
  const baseRadius = Math.min(width, height) * FIELD.baseRadius;
  const scale = scaleFor(level);
  const basePresence = presence(level);

  const cosTilt = Math.cos(tilt);
  const sinTilt = Math.sin(tilt);

  const dots: ProjectedDot[] = [];

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index] as FieldPoint;
    // Each dot turns at its own rate and drifts on its own beat: the cloud shears instead of spinning as
    // one rigid body, which is the difference between a mechanism and something alive.
    const pointYaw = yaw * point.spin + point.drift * time;
    const cosYaw = Math.cos(pointYaw);
    const sinYaw = Math.sin(pointYaw);

    const swell = Math.sin(point.phase + yaw * 6) * level * FIELD.swellGain * point.gain;
    // Outward push, then the bounce back: the scatter is radial, so the cloud keeps its shape while it moves.
    const scatter = scatterFor(level, point, time);
    const radius = point.jitter * (1 + swell + scatter) * baseRadius * scale;

    const x1 = point.x * cosYaw - point.z * sinYaw;
    const z1 = point.x * sinYaw + point.z * cosYaw;
    const y1 = point.y * cosTilt - z1 * sinTilt;
    const z2 = point.y * sinTilt + z1 * cosTilt;

    const depth = (z2 + 2) / 3;
    const perspective = focal / (focal + z2 * baseRadius * 0.6);

    dots.push({
      x: cx + x1 * radius * perspective,
      y: cy + y1 * radius * perspective,
      radius:
        (FIELD.dotSize.far + depth * (FIELD.dotSize.near - FIELD.dotSize.far)) *
        (1 + level * FIELD.levelGainOnSize * point.gain) *
        point.jitter *
        point.size,
      alpha: paused ? 0.18 : 0.18 + depth * 0.62,
      depth,
      presence: paused ? 0 : Math.max(0, Math.min(1, basePresence * point.gain)),
    });
  }

  // Far before near: without this a far dot can be drawn over a near one and the sphere flattens.
  return dots.sort((a, b) => a.depth - b.depth);
}
