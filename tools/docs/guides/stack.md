![An Electricity block in light and dark: the house's flow from the grid, and the voltage at the meter and in the house on two gauges, joined on one surface](../images/1.27/stack.webp)

The Stack card joins any cards into one block, with no gap of the page between them: one under another, or side by
side.

```yaml
type: custom:fluvy-stack-card
direction: row   # column (the default): one under another
weights: [2, 1]  # the first twice as wide as the second
divider: true    # a hairline between them
cards:
  - type: custom:fluvy-camera-card
    entity: camera.front_door
  - type: custom:fluvy-lock-card
    entity: lock.front_door
    variant: compact
```

- On its one surface the cards draw none of their own and follow one another 16 apart, as a card's own parts do; with
  `divider` a hairline stands in the middle of 40. `gap` sets that room in pixels.
- A row becomes a column where a card would be narrower than `wrap` (148 px, half a phone's section), so a phone
  never gets slivers.
- `keep_cards: true` leaves each card its own surface, colour and opacity, joined to the next: square where they
  meet, one hairline between two and one round them all.
- A `title` gives it a head, as a card's; a card hidden by its `visibility` leaves no gap, and with every card hidden
  the stack hides too.
