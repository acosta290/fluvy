![The Waste collection card in light and dark: the next collection in large type with its day and the days to go, the next two weeks as a line with a marker on each collection, and a row a bin in its own colour](../images/1.27/waste.webp)

The days the bins go out: the next collection in large type with its day and the days to go, the next two weeks as a
line with a marker on each collection, and a row a type, each in its own colour. Days are the house's calendar days:
at 22:43 a collection at midnight four days on is "in 4 days".

```yaml
type: custom:fluvy-waste-card
subtitle: Home # left out, the house's name
reminder: true # "Put out tonight" from 18:00 the evening before
reminder_until: "08:00" # and on the day itself until 08:00 (left out, none)
types:
  - entity: sensor.afvalwijzer_restafval
    name: Residual
  - entity: sensor.afvalwijzer_gft
    name: Organic
  - entity: sensor.afvalwijzer_papier
    name: Paper
```

Each type reads its own entity, whatever the integration:

```yaml
types:
  # Afvalwijzer, a date or a timestamp sensor, a date helper: its state is the date
  - sensor.afvalwijzer_pmd
  - input_datetime.christmas_trees
  # Garbage Collection: its `next_date`
  - sensor.glass
  # Waste Collection Schedule: one sensor of every bin (`details_format: upcoming`, `appointment_types` or `generic`),
  # each type told by its words; a sensor of one type that counts its days (`add_days_to: true`) needs none
  - entity: sensor.bin_collection
    match: Recycling
  # a calendar (Waste Collection Schedule's, Garbage Collection's, any other): its events that say these words
  - entity: calendar.bin_days
    match: Garden
    icon: mdi:leaf
    color: green
```

- A type with no icon and no colour of its own is drawn by its words: residual the bin, organic the leaf in green,
  paper in blue, packaging in yellow, glass in teal, recycling the arrows in blue, in any language Fluvy speaks.
- A type's `color` is any colour. A hex (`"#f2c200"`) or `rgb(242, 194, 0)` is worn exactly as typed, its icon and
  its words a step deeper or lighter only where they would not read; a colour's name (`yellow`) or a tone of your
  palette (`water`) follows your palette, as every colour does. In the editor, pick one or type its hex into the
  picker.
- `label: date` ends each row in its date, the days to go under its name; `sort: none` keeps the rows as written.
- A type that cannot be read keeps its row and says why: "No date", "Unavailable".
- `variant: compact` is the head and the next collection; `variant: tile` the next collection as a tile, its tap
  the next type's details unless it says otherwise.
