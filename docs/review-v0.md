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

## Decisions taken — 17 Dec 2026

Selom, on being asked:

1. **Swipe:** `PanResponder`. Core React Native, no new binary, no rebuild — a two-direction row swipe does
   not need a gesture library's graph.
2. **Settings:** a gear + flyout, not a third tab. Settings is somewhere you visit, not somewhere you live.
3. **Photo:** camera **and** library, entry-level first — an entry can carry pictures of the day before an
   item-level attachment exists.
4. **T42's analysis:** on-device, opt-in per recording.

### What "on-device" honestly means here

There is no on-device language model on this phone. `com.google.mlkit:genai-speech-recognition` recognises
speech and nothing else; Gemini Nano ships on Pixel 8 and later, and this is a Pixel 7. So T42 is built as a
**deterministic extractor** over the transcript — imperative phrasing and date/time patterns for tasks and
events, question and promise forms for reminders, dream markers, and tag nouns — with every extraction shown
for confirmation before it is filed. That is predictable, testable, costs no battery beyond the pass, and
keeps "nowhere else" true. It is not a model, and the task does not pretend otherwise.

## Order that follows from those decisions

Chosen for batch economy: each group touches one surface and one build cycle.

| # | Group | Tasks | Why here |
|---|---|---|---|
| 1 | Check-in surface | T38, T40, T39, T41 | Four small changes in one file area, all pure JS. The front door gets right first, and T41 is the only design work that does not depend on data. |
| 2 | Today | T30, T33, T31, T35 | T30 is the gesture decision, now unblocked. T33 (the gutter) and T31 (activities) share the same row and day read; T35 is the card's own subtext and costs almost nothing once items are already loaded. |
| 3 | Navigation completeness | T36, T37 | Detail gives T35 and the per-type presentation somewhere to land; the flyout gives T32's editor and T42's opt-in a home. |
| 4 | Schema, once | T32 + T42 | One migration serves both: duration, importance, tags, carried flag, entry type and extracted records. Built in one pass so the version table only moves once. T42's extractor first, then T32's editor UI on the same schema. |
| 5 | Native, once | T34 | The only item needing a native module (a camera/library picker), so it goes last and alone — one rebuild, after all the JS work has landed. |
