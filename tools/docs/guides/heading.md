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

- An icon wears its entity's tone while it is on (a thermostat by what it is doing; `color` gives it another, `none`
  none) and the quiet ink at rest. A tap opens the entity's details, unless the badge says otherwise.
- The badges never take a second line: where they would not stand beside the title, the last ones' words give way
  first (their icons stay, the words are read aloud), then the last badges, and only then does the title end in its
  ellipsis.
