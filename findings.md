# GRIOT — findings

Facts established by running something, not by reading the spec.

## Machine

- Node 26.8.1 resolves by default; Expo supports the 22 LTS line. Pin at T01.
- Xcode 26.6 is installed at /Applications but `xcode-select` points at CommandLineTools,
  and `simctl list runtimes` is empty: no iOS simulator exists on this machine.
- No JDK, no Android SDK. A physical Android phone is available to the owner.
- CocoaPods absent. 411 GB free.

## Model access (measured)

- OpenRouter: `402 Insufficient credits` on every paid model. 11 `:free` models only.
- Google Gemini key: prepayment depleted.
- Nous gateway (`inference-api.nousresearch.com`): working, but the key in
  `profiles/sa/config.yaml` is a redacted placeholder — direct HTTP calls 401. The `hermes` CLI
  uses stored credentials and works: `hermes -z "..." -m <model> --provider nous`.
- NVIDIA NIM also works but is not the funded route the owner wants used.

## Bake-off mechanics (what actually works)

- The guide's "one command-line coding tool, only the model differs" is satisfiable with the
  `hermes` CLI, one sandbox copy per run, `--yolo --in <run-dir>`.
- Reasoning models return empty `content` with `finish_reason=length` at low `max_tokens`;
  16000 is enough for a 700-900 line screen.
- Gate G3 (no hard-coded visual values) is a regex over the produced file; it is strict about
  layout constants (`RAIL_WIDTH = 56`) as well as colours. Passing it means the model genuinely
  used `useTheme()` throughout, not that it was lucky.
- Single-run results are noisy: laguna's U1 flipped between pass and fail across two runs of the
  same prompt. Any verdict needs repeats.

## Design

- Mockups are HTML rendered at 390x844 @2x, kept as source so they stay editable.
- Visual language: accent #3E63DD, recording red reserved for the recording state only,
  two-column plan/log timeline, 62% bottom sheet, masonry entry cards.
- Photo attachments are drawn but not in the MVP schema — D4 is open.

## Open risks

- No simulator means T00 gate 4 and T05 cannot be evidenced as the guide requires.
- Backup size and EXIF/GPS handling become real only if D4 says media is in the MVP.
