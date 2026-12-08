import { cleanup, render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';

import { ThemeProvider, useTheme } from '../src/ui/theme/useTheme';

/** Diagnostic: does a themed tree survive repeated mounts in one file? */
function Probe({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.color.bg }}>
      <Text>{label}</Text>
      <Text>{theme.scheme}</Text>
    </View>
  );
}

function wrap(label: string) {
  return render(
    <ThemeProvider scheme="light">
      <Probe label={label} />
    </ThemeProvider>,
  );
}

afterEach(async () => {
  await cleanup();
});

describe('themed harness behaviour', () => {
  it('mounts once', async () => {
    await wrap('one');
    expect(screen.getByText('one')).toBeTruthy();
  });

  it('mounts twice', async () => {
    await wrap('two');
    expect(screen.getByText('two')).toBeTruthy();
  });

  it('mounts three times', async () => {
    await wrap('three');
    expect(screen.getByText('three')).toBeTruthy();
  });

  it('mounts four times', async () => {
    await wrap('four');
    expect(screen.getByText('four')).toBeTruthy();
  });

  it('mounts five times', async () => {
    await wrap('five');
    expect(screen.getByText('five')).toBeTruthy();
  });
});
