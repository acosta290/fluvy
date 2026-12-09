Every room in one card: a row each with the room's icon, its name, its temperature and humidity, and its rounds at
the end. Left without a list, it shows every area with something in it, in the house's order of its rooms.

```yaml
type: custom:fluvy-rooms-card
default_actions: [lights, climate, covers, vacuum] # each room's lights, thermostat, blinds and robot
rooms: # left out: every area, in the house's order
  - living_room
  - area: kids_room
    name: Mia's room
    color: pink
    vacuum: vacuum.upstairs # this room's robot; left out, the card's `vacuum`, else the house's
    quick_actions: # this room's own, in place of default_actions
      - defaults # the card's default actions, here
      - entity: media_player.kids_speaker
        icon: mdi:music
        tap_action: # its own tap and hold
          action: toggle
        hold_action:
          action: more-info
```

- An area's icon from Home Assistant (`mdi:sofa`, `mdi:bed`, `mdi:stove`) is drawn as Fluvy's room; `icon` sets
  another.
- A tap opens the room's own `path`, else its page on the Rooms dashboard (or Home's Rooms view) where the house has
  one, else the area's settings for an administrator; a room's own `tap_action` and `hold_action` come first.
- `variant`: `rows`, `compact` (48 px rows, the temperature at their end) or `tiles` (two a row from a phone's width).
- The rooms' quick actions stand in columns, the lights under the lights: a room without blinds or a thermostat
  leaves that place empty. Where a quick action says its state (`show_state`), they stand packed.
- A quick action's tap switches a room's set, or an entity that is safe to switch (a light, a switch, a blind, a fan;
  a lock asks first), and opens the details of anything else; its hold opens its details. Each may have its own
  `tap_action`, `hold_action` and `double_tap_action`, a set by its word too (`group: covers`), in YAML or in the
  room's form in the editor.
- `vacuum` cleans the room: a tap sends the robot to the room's area with Home Assistant's `vacuum.clean_area`, a
  hold opens the robot, and the round is lit while it cleans. The robot is the room's `vacuum`, else the card's, else
  the house's first that cleans by area (Home Assistant 2026.3 and later: map its rooms to your areas in the robot's
  settings). It starts at once; `confirm: true` on the round asks first.
- A room's own `quick_actions` replace the card's; `defaults` among them puts the card's in that place, and written
  first it keeps them in their columns. The editor lists them first in each room's form, so an action you add comes
  after them.
- What does not fit a row gives way in order: the arrows, then the rounds from the end, then the circles.
- `max_rows: 3` shows the first three rooms and folds the rest behind a "2 more" row that opens them in place, as the
  Thermostats card does; `max_rooms` leaves the rest out. The head counts and averages every room either way.
- To fold the card away under a head, put it in an [Expander](expander.md): it remembers whether it was open.

![The Rooms card folded after three rooms: in light, Kitchen, Living room and Office, then a row saying 3 more; in dark the same card opened in place, all six rooms down to the Kids room and a Show less row. The head says 6 rooms and a 20.9° average either way](../images/1.28/rooms-fold.webp)
