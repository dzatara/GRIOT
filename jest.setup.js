/**
 * Test doubles for the two native libraries the recording field brought in.
 *
 * Both ship their own Jest setup, and both load ESM that this Jest config cannot `require`. Mocking them
 * narrowly beats widening `transformIgnorePatterns` for two packages: the tests are about our wiring - the
 * field receives a level, produces dots, and stays quiet to a screen reader when paused - never about
 * pixels, which a native canvas would not show them anyway.
 */

jest.mock('react-native-reanimated', () => {
  // No `requireActual`: its native worklets initialiser runs at import time and throws in Jest.
  // Only the hooks this app uses are needed.
  return {
    useSharedValue: (initial) => ({ value: initial }),
    useDerivedValue: (factory) => ({ value: factory() }),
    // No clock in a unit test: one synthetic frame, then nothing.
    useFrameCallback: (callback) => {
      if (typeof callback === 'function') {
        callback({ timeSinceFirstFrame: 16, timestamp: 16 });
      }
      return { setActive: () => undefined, isActive: false };
    },
    useAnimatedStyle: (factory) => factory(),
    default: {},
  };
});

jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');

  // Enough of a path builder to record what was added, so a test can assert dots were drawn at all.
  const makeBuilder = () => {
    const circles = [];
    const builder = {
      circles,
      addCircle: (x, y, r) => {
        circles.push({ x, y, r });
        return builder;
      },
      detach: () => ({ circles }),
      build: () => ({ circles }),
    };
    return builder;
  };

  return {
    Skia: {
      PathBuilder: { Make: makeBuilder },
      Path: { Make: makeBuilder },
    },
    Canvas: ({ children }) => React.createElement(View, null, children),
    Group: ({ children }) => React.createElement(View, null, children),
    Path: () => null,
    Circle: () => null,
  };
});
