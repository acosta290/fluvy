### A row of one line

A compact tile can be its own slider and end in small rounds, so a phone holds a room on a few lines:

```yaml
type: custom:fluvy-tiles-card
columns: 1
slider: true # each tile sets its level along it
tiles:
  - light.ceiling
  - entity: light.floor_lamp
    quick_actions:
      - scene.reading
  - entity: cover.living_room_blind
    quick_actions: controls # open, stop and close
  - entity: media_player.living_room
    quick_actions: controls # play or pause, and next
```

![A living room on four lines in light and dark: the ceiling light and the floor lamp each its own slider, the lamp with a scene's round, the blind with open, stop and close, the speaker with play and next](../images/1.27/tile-line.webp)

- `slider`: a drag along the tile sets a light's brightness, a blind's position, a fan's speed, a player's volume or a
  number, its line saying the figure as the finger moves; a tap still switches it and a hold opens its details. Lit,
  the tile is a pale wash of its colour and its level the whole colour. A tile may say otherwise (`slider: false`), and
  "Hold to slide" in Fluvy's preferences holds here too.
- `quick_actions`: rounds at the tile's end, as many as its width holds beside its name, the last giving way first.
  `controls` stands for the tile's own: a blind's or a valve's open, stop and close, a player's play or pause and
  next, a robot's start and dock. An entity runs what it stands for: a scene, a script, a select's next option; each
  takes its own name, icon, colour and actions, as a room's quick actions do.
- The Tile card (`size: compact`) and the Template card take the same keys; a Room card's tiles take `slider`.
