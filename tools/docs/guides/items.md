![Flights nearby as rows and as tiles](../images/1.11/items-flights.webp)

The card lists the items of a sensor's list attribute (aircraft overhead, departures, parcels), a row each, under a
head that counts them. `attribute: auto` takes the first attribute that holds a list (`flights`, `items`, `entries` or
`list` first); `items_template` gives the list as JSON instead, so any sensor works.

```yaml
# FlightRadar24: the flights preset draws itself
type: custom:fluvy-items-card
entity: sensor.flightradar24_current_in_area
title: Flights nearby
max_rows: 5
empty_text: Clear skies
```

`preset: auto` draws flights where the attribute is `flights` or the items carry a `callsign` or `flight_number`: the
callsign over the route (`AMS → BCN`), the altitude with a climbing or descending arrow, the aircraft's photo, the
nearest first. A tap opens the flight's sheet, with a link to flightradar24.com.

`show_item_icon: false` draws the rows, compact rows and tiles without their circles (their icons and pictures), the
names taking the circles' room; the head keeps its own icon.

![Two Items cards side by side in half a section, in light and dark, their rows drawn without circles: Flights nearby, KLM1412 On ground, VLG8012 descending through 4,200 ft and RYR4PV climbing through 12,500 ft; Reading departures, London Paddington 12:42, Bristol Temple Meads 12:51, Cardiff Central 13:05](../images/1.28/items-bare.webp)

### A list of your own

`preset: none` and map each field: `item_name`, `item_secondary`, `item_value`, `item_unit`, `item_icon`,
`item_image`, `item_url`.

```yaml
type: custom:fluvy-items-card
entity: sensor.metro_departures
attribute: departures
preset: none
item_name: "{line} → {destination}" # words with {field}; {a|b} takes b where a is empty
item_secondary: Platform {platform}
item_value: due                      # a field alone: due, airport.city, legs.0.from
item_unit: min
sort: due
variant: compact
```

- A number is written in your locale, a date as a moment. A ` · ` part that says nothing is dropped.
- `sort` orders by a field (`sort_order: descending` to turn it); items without the field go last.
- `max_rows` (1 to 20) is the card's height, not the list's length: fewer items keep the size.
- `item_tap: none` makes the rows still; the head's tap opens the sensor's details.

### Several values: a table

`item_values` ends each row in several values, each in a column of its own: as wide as its widest value over the
list, the figures lined up at its end. `show_columns: true` draws the values' names over them as headings.

```yaml
type: custom:fluvy-items-card
entity: sensor.appliances
attribute: appliances
preset: none
item_secondary: room
item_values:
  - value: power        # a field, or words with {field}
    name: Power         # its heading, and its label in the item's details
    unit: W
    decimals: 0
    color: "{tone}"     # a tone, a colour, a field of the item or a template
  - value: energy
    name: Today
    unit: kWh
    decimals: 2
  - value: "£{cost}"
    name: Cost
    decimals: 2
show_columns: true
```

![The appliances as a table in light and dark: power, today's energy and cost in columns under their headings, the dishwasher's power in its warning colour](../images/1.27/items-columns.webp)

- Where the row is narrow the circles go first, then the names shorten, then the columns go from the last; the item's
  details still list every value. Compact rows and tiles show the first.
- `decimals` writes every digit (`0.80`), so the figures line up. `unit` and `color` are words as written, a field
  of the item in braces (`{unit}`), and `color` may be a template too.
- Where a config has both, `item_values` wins over `item_value` and `item_unit`.
