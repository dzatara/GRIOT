import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '../src/ui/theme/useTheme';
import { TextField } from '../src/ui/components/TextField';
import { SearchBar } from '../src/ui/components/SearchBar';
import { Toggle } from '../src/ui/components/Toggle';
import { SegmentedControl } from '../src/ui/components/SegmentedControl';
import { PrivacyLevelCard } from '../src/ui/components/PrivacyLevelCard';
import { DayStrip } from '../src/ui/components/DayStrip';
import { ItemEditor } from '../src/ui/components/ItemEditor';

function wrap(ui: React.ReactElement) {
  return render(<ThemeProvider scheme="light">{ui}</ThemeProvider>);
}

afterEach(async () => {
  await cleanup();
});

describe('TextField', () => {
  it('labels the input for assistive tech', async () => {
    await wrap(<TextField label="Title" value="Call Kofi" onChangeText={() => {}} />);
    expect(screen.getByLabelText('Title')).toBeTruthy();
  });

  it('reports an invalid state as an alert message, not just a colour', async () => {
    await wrap(<TextField label="Time" value="99:99" onChangeText={() => {}} error="Use HH:MM" />);
    expect(screen.getByText('Use HH:MM')).toBeTruthy();
    // The message is announced with the field, not just recoloured.
    expect(screen.getByLabelText('Time. Use HH:MM')).toBeTruthy();
  });

  it('refuses edits while disabled', async () => {
    const onChangeText = jest.fn();
    await wrap(<TextField label="Title" value="Fixed" onChangeText={onChangeText} disabled />);
    const input = screen.getByLabelText('Title');
    await fireEvent.changeText(input, 'changed');
    expect(onChangeText).not.toHaveBeenCalled();
    expect(input.props.editable).toBe(false);
  });
});

describe('SearchBar', () => {
  it('is a search field with a name', async () => {
    await wrap(<SearchBar value="" onChangeText={() => {}} placeholder="Search your days" />);
    expect(screen.getByLabelText('Search your days')).toBeTruthy();
  });

  it('offers a clear action when there is text', async () => {
    const onChangeText = jest.fn();
    await wrap(<SearchBar value="kofi" onChangeText={onChangeText} placeholder="Search" />);
    await fireEvent.press(screen.getByLabelText(/clear/i));
    expect(onChangeText).toHaveBeenCalledWith('');
  });

  it('has no clear action when empty', async () => {
    await wrap(<SearchBar value="" onChangeText={() => {}} placeholder="Search" />);
    expect(screen.queryByLabelText(/clear/i)).toBeNull();
  });
});

describe('Toggle', () => {
  it('is a switch that reports its state', async () => {
    const onValueChange = jest.fn();
    await wrap(<Toggle label="Evening reminder" value onValueChange={onValueChange} />);
    const toggle = screen.getByRole('switch', { name: 'Evening reminder' });
    expect(toggle.props.accessibilityState.checked).toBe(true);
    await fireEvent(toggle, 'valueChange', false);
    expect(onValueChange).toHaveBeenCalledWith(false);
  });

  it('does not change while disabled', async () => {
    const onValueChange = jest.fn();
    await wrap(<Toggle label="Evening reminder" value={false} onValueChange={onValueChange} disabled />);
    const toggle = screen.getByRole('switch');
    await fireEvent(toggle, 'valueChange', true);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe('SegmentedControl', () => {
  it('exposes each segment with its selected state', async () => {
    const onChange = jest.fn();
    await wrap(
      <SegmentedControl
        options={[
          { value: 'list', label: 'List' },
          { value: 'calendar', label: 'Calendar' },
        ]}
        value="list"
        onChange={onChange}
      />,
    );

    const list = screen.getByRole('tab', { name: 'List' });
    expect(list.props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole('tab', { name: 'Calendar' }));
    expect(onChange).toHaveBeenCalledWith('calendar');
  });
});

describe('PrivacyLevelCard', () => {
  it('is a radio with its selected state', async () => {
    const onPress = jest.fn();
    await wrap(
      <PrivacyLevelCard
        title="On this phone"
        body="Nothing you say leaves your device"
        selected={false}
        onPress={onPress}
      />,
    );
    const card = screen.getByRole('radio', { name: /On this phone/ });
    expect(card.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalled();
  });

  it('cannot be chosen when disabled, and says why', async () => {
    const onPress = jest.fn();
    await wrap(
      <PrivacyLevelCard
        title="Your own AI"
        body="Bring your own key"
        selected={false}
        disabled
        badge="Coming soon"
        onPress={onPress}
      />,
    );
    const card = screen.getByRole('radio', { name: /Your own AI/ });
    await fireEvent.press(card);
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByText('Coming soon')).toBeTruthy();
  });
});

describe('DayStrip', () => {
  it('marks today and the selection separately', async () => {
    await wrap(
      <DayStrip
        days={[
          { id: 'd1', label: '7', weekday: 'Mon', hasEntries: true, isToday: true },
          { id: 'd2', label: '6', weekday: 'Sun', hasEntries: false, isToday: false },
        ]}
        selectedId="d2"
        onSelect={() => {}}
      />,
    );

    const today = screen.getByRole('button', { name: /Mon 7/ });
    expect(today.props.accessibilityLabel).toMatch(/today/i);

    const selected = screen.getByRole('button', { name: /Sun 6/ });
    expect(selected.props.accessibilityState.selected).toBe(true);
  });
});

describe('ItemEditor', () => {
  it('saves the edited title and time', async () => {
    const onSave = jest.fn();
    await wrap(
      <ItemEditor
        initial={{ title: 'Call Kofi', startLabel: '09:00', durationLabel: '30 min' }}
        onSave={onSave}
        onCancel={() => {}}
      />,
    );

    await fireEvent.changeText(screen.getByLabelText('Title'), 'Call Kofi at the studio');
    await fireEvent.press(screen.getByRole('button', { name: /save/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Call Kofi at the studio' }),
    );
  });

  it('does not save an empty title', async () => {
    const onSave = jest.fn();
    await wrap(
      <ItemEditor initial={{ title: 'Call Kofi' }} onSave={onSave} onCancel={() => {}} />,
    );

    await fireEvent.changeText(screen.getByLabelText('Title'), '   ');
    await fireEvent.press(screen.getByRole('button', { name: /save/i }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('A title is required')).toBeTruthy();
  });
});
