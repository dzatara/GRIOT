/**
 * Gallery — development only.
 *
 * Renders the primitives twice, once per scheme, from the same fixtures. This is the
 * evidence for "light and dark verified in gallery": one screenshot shows both, so a
 * component that works in one scheme and not the other is visible rather than discovered
 * at night by a user.
 */
import { ScrollView, View } from 'react-native';

import { tokens, type ColorScheme } from '../tokens.generated';
import { ThemeProvider, useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { Divider } from '../components/Divider';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { space } = useTheme();
  return (
    <View style={{ marginBottom: space[5] }}>
      <AppText variant="chip" tone="tertiary" uppercase>
        {title}
      </AppText>
      <View style={{ marginTop: space[2], gap: space[2] }}>{children}</View>
    </View>
  );
}

function Panel({ scheme }: { scheme: ColorScheme }) {
  return (
    <ThemeProvider scheme={scheme}>
      <PanelBody scheme={scheme} />
    </ThemeProvider>
  );
}

function PanelBody({ scheme }: { scheme: ColorScheme }) {
  const { color, space } = useTheme();
  return (
    <View style={{ backgroundColor: color.bg, padding: space[4], borderRadius: space[4] }}>
      <AppText variant="title">{scheme === 'dark' ? 'Dark' : 'Light'}</AppText>

      <View style={{ height: space[4] }} />

      <Section title="Type">
        <AppText variant="display">24</AppText>
        <AppText variant="title">Good morning</AppText>
        <AppText variant="heading">No set time</AppText>
        <AppText variant="body">Body copy sits at the readable minimum.</AppText>
        <AppText variant="bodyStrong">Strong body</AppText>
        <AppText variant="caption" tone="secondary">
          Caption, secondary
        </AppText>
        <AppText variant="caption" tone="tertiary">
          Caption, tertiary — the smallest thing we ask anyone to read
        </AppText>
      </Section>

      <Section title="Buttons">
        <Button label="Record" onPress={() => {}} fullWidth />
        <Button label="Open plan" onPress={() => {}} variant="secondary" fullWidth />
        <Button label="Not now" onPress={() => {}} variant="ghost" />
        <Button label="Saving…" onPress={() => {}} disabled fullWidth />
      </Section>

      <Section title="Chips">
        <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
          <Chip label="Task" />
          <Chip label="Check this" tone="warning" />
          <Chip label="Note" tone="neutral" />
        </View>
      </Section>

      <Section title="Card">
        <Card emphasis>
          <AppText variant="bodyStrong">Edit the GRIOT brand deck</AppText>
          <AppText variant="caption" tone="secondary">
            10:30 · 2 h
          </AppText>
          <View style={{ height: space[2] }} />
          <Divider />
          <View style={{ height: space[2] }} />
          <AppText variant="caption" tone="tertiary">
            Divider above is a hairline, not a border stack
          </AppText>
        </Card>
      </Section>
    </View>
  );
}

export function Gallery() {
  return (
    <ScrollView
      style={{ backgroundColor: tokens.color.light.bg }}
      contentContainerStyle={{ padding: 12, gap: 12 }}
    >
      <Panel scheme="light" />
      <Panel scheme="dark" />
    </ScrollView>
  );
}
