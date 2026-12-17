/**
 * Gallery — development only (`__DEV__` gated in App.tsx).
 *
 * Every component, in every state section 6 of the brief requires, rendered in both colour
 * schemes. This is the evidence for "gallery shows every state": a state missing here is a
 * state nobody has looked at.
 */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { tokens } from '../tokens.generated';
import { ThemeProvider, useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { TypeChip } from '../components/TypeChip';
import { ConfidenceBadge } from '../components/ConfidenceBadge';
import { EmptyState } from '../components/EmptyState';
import { InlineError } from '../components/InlineError';
import { Toast } from '../components/Toast';
import { PromptCard } from '../components/PromptCard';
import { TimelineRow } from '../components/TimelineRow';
import { RecordButton } from '../components/RecordButton';
import { Waveform } from '../components/Waveform';
import { TextField } from '../components/TextField';
import { SearchBar } from '../components/SearchBar';
import { Toggle } from '../components/Toggle';
import { SegmentedControl } from '../components/SegmentedControl';
import { PrivacyLevelCard } from '../components/PrivacyLevelCard';
import { DayStrip } from '../components/DayStrip';
import { MonthCalendar } from '../components/MonthCalendar';
import { ItemEditor } from '../components/ItemEditor';
import { AppSheet } from '../components/AppSheet';
import type { ItemKind } from '../../contracts/common';
import type { TimelineItemVM } from '../../contracts/today';

const KINDS: ItemKind[] = ['task', 'activity', 'thought', 'idea', 'dream', 'expense', 'win', 'note'];

const baseItem: TimelineItemVM = {
  id: 'i1',
  title: 'Call Kofi',
  kind: 'task',
  kindLabel: 'Task',
  status: 'planned',
  statusLabel: 'Planned',
  startLabel: '09:00',
  lowConfidence: false,
  complete: false,
  reminder: false,
};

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

function SheetDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button label="Open sheet" onPress={() => setOpen(true)} variant="secondary" />
      <AppSheet visible={open} onDismiss={() => setOpen(false)} title="Morning check-in">
        <PromptCard type="morning" prompt="What's today's plan?" />
      </AppSheet>
    </>
  );
}

function PanelBody({ label }: { label: string }) {
  const { color, space } = useTheme();
  const noop = () => {};

  return (
    <View style={{ backgroundColor: color.bg, padding: space[4], borderRadius: space[4] }}>
      <AppText variant="title">{label}</AppText>
      <View style={{ height: space[4] }} />

      <Section title="Type">
        <AppText variant="display">24</AppText>
        <AppText variant="title">Good morning</AppText>
        <AppText variant="heading">No set time</AppText>
        <AppText variant="body">Body copy sits at the readable minimum.</AppText>
        <AppText variant="bodyStrong">Body, strong</AppText>
        <AppText variant="caption" tone="secondary">
          Caption, secondary
        </AppText>
        <AppText variant="caption" tone="tertiary">
          Caption, tertiary — the smallest thing we set
        </AppText>
      </Section>

      <Section title="Button — default / secondary / text / disabled">
        <Button label="Record" onPress={noop} />
        <Button label="Open plan" onPress={noop} variant="secondary" />
        <Button label="Not now" onPress={noop} variant="ghost" />
        <Button label="Saving…" onPress={noop} disabled />
      </Section>

      <Section title="TypeChip — every kind">
        <View style={{ flexDirection: 'row', gap: space[1], flexWrap: 'wrap' }}>
          {KINDS.map((kind) => (
            <TypeChip key={kind} kind={kind} />
          ))}
        </View>
      </Section>

      <Section title="ConfidenceBadge / Chip">
        <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
          <ConfidenceBadge visible />
          <Chip label="Check this" tone="warning" />
          <ConfidenceBadge visible={false} />
        </View>
      </Section>

      <Section title="PromptCard — quiet, body">
        <Card>
          <PromptCard prompt="What's today's plan?" type="morning" />
          <View style={{ height: space[3] }} />
          <PromptCard prompt="How did the day go?" type="evening" />
        </Card>
      </Section>

      <Section title="RecordButton — idle / recording / processing / disabled">
        <View style={{ flexDirection: 'row', gap: space[3], flexWrap: 'wrap' }}>
          <RecordButton state="idle" onPress={noop} />
          <RecordButton state="recording" onPress={noop} />
          <RecordButton state="processing" onPress={noop} />
          <RecordButton state="disabled" onPress={noop} />
        </View>
      </Section>

      <Section title="Waveform — silent / speaking / paused">
        <Waveform level={0} />
        <Waveform level={0.7} />
        <Waveform level={0.3} paused />
      </Section>

      <Section title="TimelineRow — planned / done / partial / skipped / low confidence">
        <Card padded={false}>
          <TimelineRow item={baseItem} onComplete={noop} onDelete={noop} />
          <TimelineRow item={{ ...baseItem, id: '2', status: 'done', statusLabel: 'Done' }} onComplete={noop} onDelete={noop} />
          <TimelineRow item={{ ...baseItem, id: '3', status: 'partial', statusLabel: 'Partly' }} onComplete={noop} onDelete={noop} />
          <TimelineRow item={{ ...baseItem, id: '4', status: 'skipped', statusLabel: 'Skipped' }} onComplete={noop} onDelete={noop} />
          <TimelineRow item={{ ...baseItem, id: '5', lowConfidence: true }} onComplete={noop} onDelete={noop} />
        </Card>
      </Section>

      <Section title="TextField — default / error / disabled">
        <TextField label="Title" value="Call Kofi" onChangeText={noop} />
        <TextField label="Time" value="99:99" onChangeText={noop} error="Use HH:MM" />
        <TextField label="Locked" value="Read only" onChangeText={noop} disabled />
      </Section>

      <Section title="SearchBar — empty / filled">
        <SearchBar value="" onChangeText={noop} placeholder="Search your days" />
        <SearchBar value="kofi" onChangeText={noop} placeholder="Search your days" />
      </Section>

      <Section title="Toggle — on / off / disabled">
        <Toggle label="Evening reminder" value onValueChange={noop} />
        <Toggle label="Morning reminder" value={false} onValueChange={noop} />
        <Toggle label="Quiet hours" value={false} onValueChange={noop} disabled />
      </Section>

      <Section title="SegmentedControl">
        <SegmentedControl
          options={[
            { value: 'list', label: 'List' },
            { value: 'calendar', label: 'Calendar' },
          ]}
          value="list"
          onChange={noop}
        />
      </Section>

      <Section title="DayStrip — today / selected / has entries">
        <DayStrip
          days={[
            { id: 'd1', label: '8', weekday: 'Mon', hasEntries: true, isToday: true },
            { id: 'd2', label: '7', weekday: 'Sun', hasEntries: false, isToday: false },
            { id: 'd3', label: '6', weekday: 'Sat', hasEntries: true, isToday: false },
          ]}
          selectedId="d2"
          onSelect={noop}
        />
      </Section>

      <Section title="MonthCalendar — selected / has entries">
        <MonthCalendar
          monthLabel="December 2026"
          days={[
            { date: '2026-12-04', day: 4, hasEntries: false },
            { date: '2026-12-05', day: 5, hasEntries: true },
            { date: '2026-12-08', day: 8, hasEntries: true },
          ]}
          selectedDate="2026-12-08"
          onSelect={noop}
        />
      </Section>

      <Section title="PrivacyLevelCard — selected / unselected / disabled">
        <PrivacyLevelCard title="On this phone" body="Nothing you say leaves your phone." selected={false} onPress={noop} />
        <PrivacyLevelCard
          title="GRIOT AI"
          body="Your text is sent to an AI service. Audio stays on your phone."
          selected
          onPress={noop}
        />
        <PrivacyLevelCard
          title="Your own AI"
          body="Use your own API key."
          selected={false}
          disabled
          badge="Coming soon"
          onPress={noop}
        />
      </Section>

      <Section title="ItemEditor — editing">
        <ItemEditor
          initial={{ title: 'Call Kofi', startLabel: '09:00', durationLabel: '30 min' }}
          onSave={noop}
          onCancel={noop}
        />
      </Section>

      <Section title="Feedback — empty / error / toast">
        <EmptyState title="Nothing yet today" body="Your next check-in is at 08:00." actionLabel="Start now" onPress={noop} />
        <InlineError message="Could not organise this. Your words are saved." onRetry={noop} retryLabel="Try again" />
        {/* Toast positions itself absolutely; a bounded, positioned box is how a screen owns it. */}
        <View style={{ height: space[8], position: 'relative' }}>
          <Toast message="Draft kept" />
        </View>
      </Section>

      <Section title="AppSheet — closed / open">
        <SheetDemo />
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
      <View style={{ backgroundColor: tokens.color.light.bg, borderRadius: tokens.radius.lg }}>
        <ThemeProvider scheme="light">
          <PanelBody label="Light" />
        </ThemeProvider>
      </View>
      <View style={{ backgroundColor: tokens.color.dark.bg, borderRadius: tokens.radius.lg }}>
        <ThemeProvider scheme="dark">
          <PanelBody label="Dark" />
        </ThemeProvider>
      </View>
    </ScrollView>
  );
}
