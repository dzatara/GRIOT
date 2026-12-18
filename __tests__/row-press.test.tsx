import { fireEvent, render } from '@testing-library/react-native';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { I18nProvider } from '../src/ui/i18n/useT';
import { TimelineRow } from '../src/ui/components/TimelineRow';

/** Probe: does a tap on the row reach onEdit at all? */
describe('probe', () => {
  it('fires onEdit on press', async () => {
    const onEdit = jest.fn();
    const view = await render(
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <TimelineRow
            item={{ id: 'i1', title: 'Call Kofi', kind: 'task', kindLabel: 'Task', status: 'planned', statusLabel: 'Planned', lowConfidence: false, complete: false, reminder: false }}
            onComplete={jest.fn()}
            onDelete={jest.fn()}
            onEdit={onEdit}
          />
        </I18nProvider>
      </ThemeProvider>,
    );
    fireEvent.press(view.getByRole('button', { name: /Call Kofi/ }));
    expect(onEdit).toHaveBeenCalled();
  });
});
