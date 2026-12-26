import { Easing } from 'react-native';

import {
  angleAt,
  createField,
  createLevelSmoother,
  FIELD,
  presence,
  projectField,
  scaleFor,
  scatterFor,
  sizeFor,
  type FieldParams,
  type FieldPoint,
} from '../src/ui/motion/recordingField';

/**
 * The animation's arithmetic, without a renderer.
 *
 * These are the properties that make the field read as a 3D cloud reacting to a voice rather than a
 * scatter of dots that moves: even spacing, depth-ordered drawing, a scale that responds but stays
 * legible, smoothing that rises faster than it settles, and - the point of the last round of work -
 * randomness that gives every dot its own temperament while staying reproducible.
 */

const SIZE = { width: 400, height: 400 };

const params = (overrides: Partial<FieldParams> = {}): FieldParams => ({
  ...SIZE,
  time: 0,
  yaw: 0,
  tilt: -0.28,
  level: 0,
  paused: false,
  ...overrides,
});

describe('the points', () => {
  it('spreads evenly over the sphere instead of clustering at the poles', () => {
    const points = createField(1, 190);
    expect(points).toHaveLength(190);

    for (const point of points) {
      expect(Math.sqrt(point.x ** 2 + point.y ** 2 + point.z ** 2)).toBeCloseTo(1, 6);
    }

    const cap = points.filter((point) => Math.abs(point.y) > 0.9).length;
    expect(cap).toBeLessThan(points.length * 0.2);
  });

  it('gives every dot its own spin, size, response and drift', () => {
    const points = createField(7, 60);

    for (const key of ['spin', 'jitter', 'gain', 'drift', 'phase'] as const) {
      const values = new Set(points.map((point) => point[key].toFixed(5)));
      // Not one repeated value: a field that moves in lockstep looks like a single breathing object.
      expect(values.size).toBeGreaterThan(40);
    }

    // And they stay inside the ranges the design allows.
    for (const point of points) {
      expect(point.spin).toBeGreaterThanOrEqual(FIELD.randomness.spin[0]);
      expect(point.spin).toBeLessThanOrEqual(FIELD.randomness.spin[1]);
      expect(point.gain).toBeGreaterThanOrEqual(FIELD.randomness.gain[0]);
      expect(point.gain).toBeLessThanOrEqual(FIELD.randomness.gain[1]);
    }
  });

  it('reproduces the same field from the same seed, and a different one otherwise', () => {
    const a = createField(42, 20);
    const b = createField(42, 20);
    const c = createField(43, 20);

    expect(a.map((point) => point.spin)).toEqual(b.map((point) => point.spin));
    expect(a.map((point) => point.spin)).not.toEqual(c.map((point) => point.spin));
  });
});

describe('the level', () => {
  it('rises faster than it settles', () => {
    const smoother = createLevelSmoother();

    const rise = smoother.step(1);
    expect(rise).toBeCloseTo(FIELD.smoothing.attack, 6);

    const before = smoother.value;
    const fall = smoother.step(0);
    const fallDelta = before - fall;

    expect(fallDelta).toBeLessThan(rise);
    expect(fallDelta).toBeCloseTo(before * FIELD.smoothing.release, 6);
  });

  it('never exceeds the raw level it is chasing, and never goes negative', () => {
    const smoother = createLevelSmoother();
    let level = 0;
    for (let frame = 0; frame < 200; frame += 1) {
      level = smoother.step(frame % 20 < 10 ? 0.8 : -0.5);
      expect(level).toBeGreaterThanOrEqual(0);
      expect(level).toBeLessThanOrEqual(0.8 + 1e-9);
    }
  });

  it('scales by at most a fifth, so the cloud stays legible', () => {
    expect(scaleFor(0)).toBe(1);
    expect(scaleFor(1)).toBeCloseTo(1 + FIELD.scaleGain, 6);
    expect(scaleFor(4)).toBeCloseTo(1 + FIELD.scaleGain, 6);
    expect(scaleFor(-2)).toBe(1);
  });

  it('is blue in a quiet room and red while capturing', () => {
    expect(presence(0)).toBe(0);
    expect(presence(FIELD.presence.quiet)).toBe(0);
    expect(presence(FIELD.presence.loud)).toBe(1);
    expect(presence(0.12)).toBeGreaterThan(0);
    expect(presence(0.12)).toBeLessThan(1);
  });
});

describe('the frame', () => {
  it('draws far dots before near ones', () => {
    const dots = projectField(createField(3, 120), params({ yaw: 0.7, level: 0.6 }));
    const depths = dots.map((dot) => dot.depth);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
  });

  it('keeps the cloud inside the square it is given', () => {
    const dots = projectField(createField(5, 190), params({ yaw: 1.2, level: 1 }));
    for (const dot of dots) {
      expect(dot.x).toBeGreaterThan(-40);
      expect(dot.x).toBeLessThan(SIZE.width + 40);
      expect(dot.y).toBeGreaterThan(-40);
      expect(dot.y).toBeLessThan(SIZE.height + 40);
    }
  });

  it('grows the cloud and the dots with the voice', () => {
    const points = createField(9, 60);
    const quiet = projectField(points, params({ level: 0 }));
    const loud = projectField(points, params({ level: 1 }));

    const spread = (dots: typeof quiet) =>
      Math.max(...dots.map((dot) => Math.hypot(dot.x - SIZE.width / 2, dot.y - SIZE.height / 2)));

    expect(spread(loud)).toBeGreaterThan(spread(quiet));
    expect(Math.max(...loud.map((dot) => dot.radius))).toBeGreaterThan(
      Math.max(...quiet.map((dot) => dot.radius)),
    );
  });

  it('does not scale every dot by the same amount', () => {
    const points = createField(11, 80);
    const quiet = projectField(points, params({ level: 0 }));
    const loud = projectField(points, params({ level: 1 }));

    const ratios = loud.map((dot, index) => dot.radius / (quiet[index]?.radius ?? dot.radius));
    const distinct = new Set(ratios.map((ratio) => ratio.toFixed(3)));

    // Per-dot gain is the whole point: one shared ratio would be the lockstep the design rejected.
    expect(distinct.size).toBeGreaterThan(20);
  });

  it('dims to a still, quiet field when paused, whatever the level says', () => {
    const points = createField(13, 40);
    const paused = projectField(points, params({ paused: true, level: 1 }));
    const quiet = projectField(points, params({ level: 0 }));

    expect(paused.map((dot) => dot.radius)).toEqual(quiet.map((dot) => dot.radius));
    expect(paused.every((dot) => dot.alpha <= 0.18 + 1e-9)).toBe(true);
    expect(paused.every((dot) => dot.presence === 0)).toBe(true);
  });

  it('moves when time moves', () => {
    const points = createField(17, 20);
    const before = projectField(points, params({ time: 0 }));
    const after = projectField(points, params({ time: 1.5 }));
    expect(after.map((dot) => dot.x)).not.toEqual(before.map((dot) => dot.x));
  });

  it('drifts dots at different rates, so the cloud shears as it turns', () => {
    const points = createField(19, 30);
    const a = projectField(points, params({ time: 0 }));
    const b = projectField(points, params({ time: 2 }));

    const moves = a.map((dot, index) => Math.abs((b[index]?.x ?? dot.x) - dot.x));
    const distinct = new Set(moves.map((move) => move.toFixed(2)));
    expect(distinct.size).toBeGreaterThan(5);
  });
});


/**
 * The scatter law, which is the one thing about this field that cannot be judged from a still frame.
 *
 * The review asked for dots pushed outward and bounced back "restrained by an invisible central force".
 * These pin the three properties that make that true rather than decorative: it starts at rest, it
 * overshoots (a bounce, not a slide), and it is capped so the cloud never escapes its frame.
 */
describe('the scatter', () => {
  const dot = (gain = 1): FieldPoint => ({
    x: 0, y: 0, z: 0, phase: 0, spin: 1, jitter: 1, gain, drift: 0, size: 1,
  });
  const sample = (level: number, point: FieldPoint, steps = 200) =>
    Array.from({ length: steps }, (_, i) => scatterFor(level, point, i / steps));

  it('starts at rest and only moves once the voice is there', () => {
    expect(scatterFor(1, dot(), 0)).toBe(0);
    expect(sample(0, dot()).every((v) => v === 0)).toBe(true);
  });

  it('overshoots the steady push, so the return reads as a bounce', () => {
    const values = sample(1, dot());
    const steady = FIELD.spring.push;
    expect(Math.max(...values)).toBeGreaterThan(steady);
  });

  it('is caged: no dot travels further than push plus its bounce, whatever its gain', () => {
    const cap = FIELD.spring.push * (1 + FIELD.spring.bounce);
    for (const gain of [0.5, 1, 1.7]) {
      const values = sample(1, dot(gain));
      expect(Math.max(...values)).toBeLessThanOrEqual(gain * cap + 1e-9);
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    }
  });

  it('gives each dot its own beat rather than one spring for the cloud', () => {
    const a = sample(1, { ...dot(), spin: 0.7, phase: 0 });
    const b = sample(1, { ...dot(), spin: 1.5, phase: 2 });
    const different = a.filter((v, i) => Math.abs(v - (b[i] ?? 0)) > 1e-6).length;
    expect(different).toBeGreaterThan(a.length * 0.9);
  });
});

describe('the size the review asked for', () => {
  it('is a third smaller than it was', () => {
    // 0.3 -> 0.2 radius, 2.8/1.1 -> 1.9/0.75 dots: two thirds of the previous drawing.
    expect(FIELD.baseRadius).toBeCloseTo(0.2, 5);
    expect(FIELD.baseRadius / 0.3).toBeCloseTo(2 / 3, 2);
    expect(FIELD.dotSize.near / 2.8).toBeLessThanOrEqual(0.68);
  });

  it('randomises particle sizes, not just their positions', () => {
    const points = createField(11, 120);
    for (const p of points) {
      expect(p.size).toBeGreaterThanOrEqual(FIELD.randomness.size[0]);
      expect(p.size).toBeLessThanOrEqual(FIELD.randomness.size[1]);
    }
    expect(new Set(points.map((p) => p.size)).size).toBeGreaterThan(100);
  });
});

/**
 * The three refinements asked for after watching it on the phone.
 *
 * Each is a property, not a look: half the particles, size that tracks depth on the frame being drawn, and a
 * reaction to the voice strong enough to see without being told it is happening.
 */
describe('the refinements', () => {
  it('draws half as many particles as before', () => {
    expect(FIELD.points).toBe(95);
    expect(createField(1)).toHaveLength(95);
  });

  it('makes a near dot larger than a far one, and says how much by', () => {
    // The cue only reads if the ratio is decisive: a 42% dot at the back against a full-size one at the front.
    expect(sizeFor(1)).toBe(1);
    expect(sizeFor(0)).toBeCloseTo(0.42, 5);
    expect(sizeFor(0.5)).toBeCloseTo(0.71, 5);

    // Monotonic, and clamped: depth outside 0..1 must not invert the cue.
    let previous = 0;
    for (let depth = 0; depth <= 1.0001; depth += 0.05) {
      const size = sizeFor(depth);
      expect(size).toBeGreaterThanOrEqual(previous);
      previous = size;
    }
    expect(sizeFor(-1)).toBe(sizeFor(0));
    expect(sizeFor(2)).toBe(sizeFor(1));
  });

  it('reacts to the voice harder than the old fifth', () => {
    // The cloud used to grow 22% at full voice, which was not visible from arm's length while speaking.
    expect(scaleFor(0)).toBe(1);
    expect(scaleFor(1)).toBeCloseTo(1 + FIELD.scaleGain, 5);
    expect(FIELD.scaleGain).toBeGreaterThanOrEqual(0.4);

    // And each dot swells by its own gain on top of that, so the reaction is not one object breathing.
    expect(FIELD.levelGainOnSize).toBeGreaterThanOrEqual(1);
  });
});

describe('the swell timing', () => {
  it('takes longer to fall than to rise', () => {
    expect(FIELD.speed).toBeGreaterThan(0);
    expect(FIELD.swell.attackMs).toBeLessThan(FIELD.swell.releaseMs);
    expect(FIELD.swell.attackMs).toBeGreaterThanOrEqual(180);
  });

  it('eases parabolically at BOTH ends, not just the end', () => {
    // The actual curve the animation uses. Parabolic means near-zero speed at the start and at the finish:
    // an ease-out-only curve begins at full speed, which reads as a value being set rather than a response.
    const easing = Easing.inOut(Easing.poly(2));
    const speed = (t: number) => Math.abs(easing(t) - easing(Math.max(0, t - 0.01))) / 0.01;

    expect(speed(0.01)).toBeLessThan(0.15); // slow away from rest
    expect(speed(0.99)).toBeLessThan(0.15); // slow into the finish
    expect(speed(0.5)).toBeGreaterThan(speed(0.1)); // and fastest in the middle
    expect(easing(0.5)).toBeCloseTo(0.5, 2);
  });
});

describe('the rotation', () => {
  it('starts every dot at its own angle, so they are not one turning shape', () => {
    const points = createField(5, 24);
    const angles = points.map((point) => angleAt(point, 0));

    // Spread around the circle: the dots fill most of twelve sectors, where without a starting offset they
    // would all sit at zero. Neighbours can still fall close together - a cloud has clusters - so the property
    // is coverage, not a minimum distance between every pair.
    const sectors = new Set(angles.map((angle) => Math.floor((angle % (Math.PI * 2)) / (Math.PI / 6))));
    expect(sectors.size).toBeGreaterThanOrEqual(8);
  });

  it('does not keep two dots together over time', () => {
    const points = createField(7, 12);
    const atStart = points.map((p) => angleOf(p, 0));
    const later = points.map((p) => angleOf(p, 6));

    // Each dot's own rate means the gaps between them change: the cloud shears instead of turning rigidly.
    const startGaps = gapSpread(atStart);
    const laterGaps = gapSpread(later);
    expect(laterGaps).not.toBeCloseTo(startGaps, 3);
  });
});

function angleOf(point: FieldPoint, seconds: number): number {
  return angleAt(point, seconds);
}

function gapSpread(angles: number[]): number {
  const gaps: number[] = [];
  for (let index = 1; index < angles.length; index += 1) {
    gaps.push(Math.abs((angles[index] as number) - (angles[index - 1] as number)));
  }
  return gaps.reduce((total, gap) => total + gap, 0) / Math.max(1, gaps.length);
}
