A title over a group of cards, with how many of its entities are on at its end; or, as badges, each entity's icon and
state after the title, as Home Assistant's own heading shows them.

```yaml
type: custom:fluvy-heading-card
title: Living room
variant: badges
path: /dashboard-home/living # the chevron after the badges
entities:
  - sensor.living_temperature
  - entity: light.ceiling
    state_display: icon # its icon alone (Home Assistant's `show_state: false`)
  - entity: binary_sensor.bay_window
    show_when: { state: 'on' } # only while it is open
  - entity: sensor.washer
    state_content: last_changed
```

![Heading cards drawn as badges, in light over dark: Living room followed by 21.4 °C, 40 %, and its lamp, blind and speaker as icons, the lit ones in their colour; Living room and kitchen with icons only and a chevron; and Living room again at the large size, all on one line each](../images/1.28/heading-badges.webp)

- An icon wears its entity's tone while it is on (a thermostat by what it is doing; `color` gives it another, `none`
  none) and the quiet ink at rest. A reading (a sensor, a number) has nothing to switch: its `color` shows whenever it
  reads, as in Home Assistant's own heading. A tap opens the entity's details, unless the badge says otherwise.
- The badges never take a second line: where they would not stand beside the title, the last ones' words give way
  first (their icons stay, the words are read aloud), then the last badges, and only then does the title end in its
  ellipsis.
- A badge says what a template answers (`template`, the badge's entity being `entity` in it) in the colour another
  answers (`color`: a tone's name, a colour, or nothing for its own), with the icon a third names (`icon`: an id such
  as `mdi:water-alert`), its `unit`, `decimals` and `thresholds` as an Entities row's values take them; each follows
  its template as it changes. One with nothing to say (a template empty or failed, and no icon) is left out, the others
  stay:

```yaml
type: custom:fluvy-heading-card
title: Bedroom
variant: badges
entities:
  - entity: sensor.bedroom_temperature
    template: '{{ states(entity) }} °C'
    color: "{{ 'danger' if states(entity) | float(0) > 26 else 'warning' if states(entity) | float(0) > 24 }}"
  - entity: sensor.bedroom_humidity
    icon: "{{ 'mdi:water-alert' if states(entity) | float(0) > 60 else 'mdi:water' }}"
  - entity: sensor.bedroom_co2
    icon: mdi:molecule-co2
    unit: ppm
    thresholds: [{ value: 1200, tone: danger }]
```

![A heading named Climate with three badges, in light and in dark: the study's 22.7 °C beside a thermometer in amber, the colour its template answers past 22 °C; the cellar's 51.8 % beside the humid drop its template names past 50 %, in the water tone; the garden's 3.9 °C beside a snowflake in its own cool colour](../images/1.28/heading-badges-templates.webp)
