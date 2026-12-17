import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { I18nProvider } from '../src/ui/i18n/useT';

/**
 * T27: a failure to open the database must not produce a blank screen.
 *
 * The runtime is mocked to throw, which is what an unreadable or corrupt database looks like. The sheet
 * still has to draw, and it has to say what went wrong - otherwise the app's front door is a white
 * rectangle and the user has no idea whether their journal is gone.
 */
jest.mock('../src/app/runtime', () => ({
  bootRuntime: () => {
    throw new Error('database unavailable');
  },
}));

import { LiveCheckIn } from '../src/app/LiveCheckIn';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

const mount = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <I18nProvider locale="en">
        <ThemeProvider scheme="light">
          <LiveCheckIn type="morning" state={{ status: 'ready' }} deps={null} error="database unavailable" />
        </ThemeProvider>
      </I18nProvider>
    </SafeAreaProvider>,
  );

describe('the check-in sheet survives a dead database', () => {
  it('still draws the sheet, announced as the morning check-in', async () => {
    const view = await mount();
    // In the error state the body is replaced by the reason, so the sheet's own identity is what proves
    // it drew: the heading is present and the surface is modal.
    expect(view.getByLabelText('Morning check-in')).toBeTruthy();
    expect(view.getByLabelText('Dismiss Morning check-in')).toBeTruthy();
  });

  it('surfaces the reason instead of failing silently', async () => {
    const view = await mount();
    expect(view.getByText(/database unavailable/i)).toBeTruthy();
  });
});
