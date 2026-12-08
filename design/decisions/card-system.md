# Decision D5 — card system, palette kept

Owner decision, 8 December, after reviewing `design/UI.pdf`.

`design/UI.pdf` is a personal design exploration, not the product direction. Its **card system**
is adopted; its palette is not.

## Adopted

- Date-led hierarchy: the day-of-month numeral is the largest element in a card.
- Sparse metadata: creation time above the numeral, month below it in small caps.
- Media shown inside the card (thumbnails), audio indicated by a marker.
- One feature card at the top, full width, with a larger numeral.
- Uneven column bottoms — the rhythm the reference was reaching for.

## Not adopted

- The orange/burgundy ground and black cards. The palette stays the neutral token set already in
  `design/tokens.json`, per the owner: the PDF is an exploration, and the MVP is not re-themed.
- Cards as individual timestamped moments. **A card is a day**, and the timestamp on it is the
  creation time of that day's entry.

## Consequence recorded

The numeral needed a type step the token set did not carry, so `type.display` (36/40, 600) was
added to `tokens.json` (v0.2.0) and the generator re-run. No colour role was added or removed.

Column assignment alternates rather than packing by height. Packing gave flush columns and broke
chronology — the first render read 6, 4 down the left and 5, 3 down the right. For an archive the
order is worth more than the flush edge.
