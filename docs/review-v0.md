# Review — GRIOT v0.0

Selom's first hands-on pass on the installed build, 17 December 2026. The app is version `0.1.0`; the
build under review is the one he calls **v0.0**. His words are kept in full below, then mapped to tasks
(T30–T42) on `docs/status.html` so nothing is lost in paraphrase.

## His review, verbatim

### TODAY PAGE

> - Tasks on today page "note" and "check file" dont seem to have significant relevance, also are too
>   small to click properly. Lets replace them with a swipe gesture that marks the task as done or deletes
>   the task.
> - Below tasks (which I assume are tasks for that day) must be other entry of activities for that day.
>   Today will reflect detail for the current days entries.
> - Provide colored row for tasks that may span multiple days or remain unfinished. Task properties should
>   allow for tweeking date, duration, importance, tags etc.
> - If left space is for time-stamp lets provide sample time stamps to determine the look, if otherwise,
>   lets fill with dummy data.
> - How does a user add photo?

### ENTRIES

> - blue subtext on bottom left of the day card should be tags of items within the journal entry including
>   media types embeded etc.
> - No detail view on entries

### PROFILE

> - currently no button/icon for profile and persona settings as well as general app settings etc. Will a
>   flyout menu solve this?

### CHECK-IN

> - record button should be closer to base so finger can reach easily.
> - "Type instaed" should be a swipe operation that reveals a text box
> - Record page should switch button and record animation positions
> - record animation: reduce size by a 3rd, Particle sizes need to be randomized and scaling should displace
>   particles outward with organic bounce return (more of a scatter effect restrained by an invisible
>   central force)
> - recorded entry must be analysed for potential task items and tasks created using the ai text analysis.
>   Event entries must be stored as events of the day under tasks and analysed for timestamps. If a dream,
>   it must be tagged as such, If a reminder, it must be tagged as such. Lets think of other useful entry
>   types and ways to present those records helpfully.

## The tasks

| Task | What it is | Lane |
|---|---|---|
| T30 | Swipe a row to complete or delete; the chips come off | UI |
| T31 | Today lists the day's activities below the tasks | UI |
| T32 | Rolling/unfinished tasks coloured, with editable date, duration, importance, tags | Function |
| T33 | Decide the left gutter: sample time-stamps or something else | UI |
| T34 | A way to add a photo | Function |
| T35 | Day-card subtext = the entry's item tags and media types | UI |
| T36 | Entry detail view, pushed from a card and from a row | UI |
| T37 | Entry point for profile, persona and app settings | UI |
| T38 | Record button moved into thumb reach | UI |
| T39 | "Type instead" becomes a swipe that reveals the editor | UI |
| T40 | Field above, controls below on the record screen | UI |
| T41 | Field a third smaller, sizes randomised, outward scatter with organic return | Design |
| T42 | Analyse a recording into typed records: tasks, events, dreams, reminders | Function |

## What each one costs, honestly

- **No new binary needed:** T31, T33, T35, T36, T37, T38, T39, T40, T41, and half of T32 and T42.
- **Needs a native module and a rebuild:** T30 (a gesture library, unless it is built on core
  `PanResponder`), T34 (camera/library picker). Both are one rebuild, not one per change.
- **Needs schema work:** T32 (duration, importance, tags, carried flag), T42 (entry types and a
  `records` table or an items extension).
- **Needs a decision from Selom:** see below.

## Decisions this review raises

1. **Swipe implementation** — `react-native-gesture-handler` (native, rebuild, the standard) or core
   `PanResponder` (no rebuild, more code, no simultaneous-gesture coordination). My recommendation:
   `PanResponder` for a two-direction row swipe; it is a small, self-contained gesture and does not need
   the library's gesture graph.
2. **Profile/settings pattern** — flyout from a gear, or a third tab. My recommendation: a gear in the
   Today header opening a sheet, because Settings is a place you visit, not a place you live.
3. **Photo path** — camera, library, or both; and whether a photo belongs to an item (a photo of what you
   did) or to the entry (a photo of the day). My recommendation: both, entry-level first.
4. **T42's analysis** — on-device classification, or the remote model path already built for organising
   (which contradicts "nowhere else" for anyone who has not opted in). My recommendation: opt-in per
   recording, never silent, and the entry is filed either way.

## Order I would build them in

1. **T38, T40, T41, T39** — the check-in surface, because it is the front door and all four are small.
2. **T30, T33, T31** — Today: the gesture, the gutter decision, then activities beneath.
3. **T36** — entry detail, which also gives T35 somewhere to lead.
4. **T37** — settings entry, which T32's property editor and T42's opt-in both need.
5. **T32, T35, T42, T34** — the ones that need schema or a rebuild; T42 last because it depends on
   everything above.
