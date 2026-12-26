import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { entryDetailFull } from '../src/contracts/fixtures/entryDetail';
import type { ScreenState } from '../src/contracts/common';
import type { EntryDetailCommands } from '../src/contracts/entryDetail';
import { EntryDetailScreen } from '../src/ui/screens/EntryDetail';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * Photos on an entry, as the screen shows them.
 *
 * The rule worth holding is that a photo is drawn, not described: a media row listed by name alone is a caption
 * for something nobody can see. And the way in has to exist even when nothing is attached yet — otherwise the
 * first photo can never be added.
 */
const ready = { status: 'ready' } as ScreenState;
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const withPhoto = {
  ...entryDetailFull,
  media: [
    { id: 'm1', kind: 'photo' as const, label: 'Photo', uri: 'file:///documents/media/e1/a-thumb.jpg' },
  ],
};

function wrap(vm = withPhoto, addPhoto = jest.fn()) {
  const commands: EntryDetailCommands = {
    addPhoto,
    play: jest.fn(),
    pause: jest.fn(),
    exportEntry: jest.fn(),
    remove: jest.fn(),
    retry: jest.fn(),
  };
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <EntryDetailScreen vm={vm} state={ready} commands={commands} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('photos on an entry', () => {
  it('draws the thumbnail rather than naming it', async () => {
    await wrap();
    const image = screen.getByLabelText('Photo');
    expect(image.props.source.uri).toContain('a-thumb.jpg');
  });

  it('offers the way in even when nothing is attached', async () => {
    await wrap({ ...entryDetailFull, media: [] });
    expect(screen.getByRole('button', { name: entryDetailFull.addPhotoLabel })).toBeTruthy();
  });

  it('asks for a photo from the library', async () => {
    const addPhoto = jest.fn();
    await wrap(withPhoto, addPhoto);
    fireEvent.press(screen.getByRole('button', { name: entryDetailFull.addPhotoLabel }));
    expect(addPhoto).toHaveBeenCalledWith('library');
  });
});
