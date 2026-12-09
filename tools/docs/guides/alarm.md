### The modes in your words

`mode_names` gives a mode a name of its own on its tile, its chip and the badge while it is in force, and
`mode_descriptions` the line under it; `show_mode_descriptions: false` leaves each tile with its name alone. A mode
left empty keeps Fluvy's words. The editor holds them under *What it shows › Names of the modes*.

```yaml
type: custom:fluvy-alarm-card
entity: alarm_control_panel.house
mode_names:
  disarm: Disarmed
  arm_home: Partial
  arm_away: Armed
mode_descriptions:
  disarm: 'Off'
  arm_home: Doors
  arm_away: All rooms
```

![The Alarm card in light and dark with its modes named: a badge saying Partial in the head, and three tiles, Disarmed with Off under it, Partial with Doors, chosen, and Armed with All rooms](../images/1.28/alarm-names.webp)
