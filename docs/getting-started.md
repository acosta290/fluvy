# Getting started

Ten minutes after installing Fluvy, this is the house.

## Start here

There are three ways to build with Fluvy. Most houses start with the first and reach for the others only where they
want more:

- **An automatic dashboard.** Fluvy builds it from your areas, devices and energy, and keeps it up to date as the house
  changes: one tap in the panel ([step 4](#4-let-it-build-a-dashboard),
  [the automatic dashboard](automatic-dashboard.md)).
- **Customise it.** Hide, move and tune its views and cards, thin out or add to its lists and add cards of your own,
  while it goes on building the rest ([Customise](automatic-dashboard.md#customise)).
- **Your own view.** Any dashboard of Home Assistant's, with Fluvy's cards added by hand from the card picker, each with
  its own form ([step 5](#5-add-a-card-by-hand), [the cards](cards.md)).

Every setting in the panel starts at a value that already looks right: change one only when you want something else.

## 1. Wear the theme

Open your profile (your name at the bottom of the sidebar) and choose **Fluvy** under *Theme*. The theme carries the
colours of every page; without it Fluvy's cards still work, but the rest of Home Assistant keeps its own look. The
panel's *Scope* tab offers the theme too.

## 2. Pick the look

Open **Fluvy** in the sidebar → **Appearance**. Fifteen palettes: a pastel line (Linen is the default) and an electric
one, or a custom accent on a warm, neutral or cool base. Three shapes (soft, round, crisp). What an administrator
chooses here is the house's look; anyone can keep a palette of their own in the same tab.

## 3. Decide where it applies

**Scope**: the look on Fluvy's dashboards only, or **everywhere** — Home Assistant's own pages, dialogs and forms in
the same design — with switches for the frame, the icons of the sidebar and of Settings, and the Activity and History
pages. "Everywhere" works while the theme Home Assistant wears for you is Fluvy; another theme keeps its pages and
Fluvy stays on its dashboards.

## 4. Let it build a dashboard

**Dashboards** → *Create* beside **Home**. The automatic dashboard reads your areas, devices, entities and energy
preferences and builds Home, Rooms, Lights, Climate, Energy, Security, Media, Agenda and Sensors — each when your
house has what it shows. It is a normal dashboard: open its raw configuration and it is one line,
`strategy: { type: custom:fluvy-home }`, with the options [the page about them](automatic-dashboard.md) lists. Four
more templates sit under it — Rooms, Energy, Security and a Wall for a tablet — each a dashboard of its own.

## 5. Add a card by hand

Edit any dashboard → **Add card** → the cards are listed as **Fluvy · …** with a live preview. Every card has an
editor form; every option is documented in [the cards](cards.md).

## 6. Make it yours

**Preferences**: the language of the cards (Home Assistant's or your own), motion (full or reduced), haptics on a
phone. These are yours, on every device you sign in on.
