import { render, screen } from '@testing-library/react-native';

import { Text } from 'react-native';
import { I18nProvider, useT } from '../src/ui/i18n/useT';

/**
 * T03's last gap was "language switch in a gallery": the app shipped 108 keys per locale and no way to
 * see the other one. The switch is a context, so a screen does not have to be told its language — it
 * reads whatever the provider holds.
 */

function Probe() {
  const t = useT();
  return <Text>{t('entries.title')}</Text>;
}

describe('the locale provider actually switches copy', () => {
  it('renders English by default, with no provider', async () => {
    await render(<Probe />);
    expect(screen.getByText('Entries')).toBeTruthy();
  });

  it('renders French inside the provider', async () => {
    await render(
      <I18nProvider locale="fr">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.queryByText('Entries')).toBeNull();
  });

  it('can translate into a specific locale regardless of the current one', async () => {
    function Both() {
      const french = useT('fr');
      const english = useT('en');
      return <Text>{`${english('entries.title')} / ${french('entries.title')}`}</Text>;
    }

    await render(<Both />);
    expect(screen.getByText('Entries / Entrées')).toBeTruthy();
  });
});
