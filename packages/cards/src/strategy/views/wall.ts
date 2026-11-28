import type { AreaRegistryEntry } from '@fluvy/core';
import { byArea, capped, moreCard, moreKeys } from '../caps.js';
import { listed, part } from '../edit.js';
import { entityRows, full, helloCard, readoutsCards, section, thermostat } from '../layout.js';
import { roomCard, roomPart, roomsOf } from '../rooms.js';
import type { Card, Section, StrategyContext, ViewSpec } from '../types.js';

/*
 * The wall dashboard (`custom:fluvy-wall`): the approved tablet composition, two columns read from a metre away —
 * the greeting, the clock, the readings, the scenes and the rooms on the left; the thermostat, the security rows
 * and who is home on the right. No tabs: a room opens as a subview and comes back here.
 */

/**
 * The rooms a wall shows: the ones asked for that exist, in that order — one chosen and empty is kept, its card saying
 * so — else every room with something in it.
 */
export function wallRooms(ctx: StrategyContext): AreaRegistryEntry[] {
  if (!ctx.areas) return roomsOf(ctx.home);
  return ctx.areas
    .map((id) => ctx.home.areas.find((area) => area.area_id === id))
    .filter((area): area is AreaRegistryEntry => area !== undefined);
}

function wallView(ctx: StrategyContext): Section[] {
  const { home, t, weather, style } = ctx;
  const scenes = listed(ctx, 'scenes', home.scenes, { title: t('strategy.scenes') }).slice(
    0,
    style.scenes ?? 6,
  );
  // the scenes' chips, each by its display name (or as the dashboard asks), two alike told apart (#170)
  const chipName = home.apart(scenes, (id) => home.entityLabel(id));
  const people = listed(ctx, 'people', home.people);
  const rows = (title: string, ids: readonly string[], extra: Record<string, unknown> = {}): Card =>
    full('entities', { title, rows: entityRows(home, ids), ...extra });
  const readings = capped(
    ctx,
    { key: 'readings', title: 'strategy.readings', icon: 'fluvy:thermo' },
    home.temperatures,
    (ids) => readoutsCards(home, ids, { variant: 'row' }).map((card) => [card]),
  );
  // the wall's six rows of what secures the house
  const secured = capped(
    ctx,
    { key: 'security', title: 'strategy.security', icon: 'fluvy:shield', cap: 6 },
    [...home.alarms, ...home.locks, ...home.gateways, ...home.openings],
    (ids) => byArea(ctx, ids, t('strategy.security'), (title, own) => [rows(title, own)]),
  );
  const left: Card[] = [
    // the greeting, unless the dashboard has it nowhere (`greeting: hide`): then it starts hidden, Customise's to show
    ...part(ctx, 'hello', [helloCard(ctx)], ctx.greeting === 'hide'),
    ...part(ctx, 'clock', [full('clock', { variant: 'side', ...(weather ? { weather } : {}) })]),
    ...part(ctx, 'readings', [
      ...readoutsCards(home, readings.shown, { variant: 'row' }),
      ...moreCard(readings),
    ]),
    ...part(
      ctx,
      'scenes',
      scenes.length
        ? [
            {
              type: 'custom:fluvy-chips-card',
              chips: scenes.map((id) => ({
                name: chipName(id),
                icon: 'fluvy:sparkle',
                tap_action: {
                  action: 'perform-action',
                  perform_action: 'scene.turn_on',
                  target: { entity_id: id },
                },
              })),
            } as Card,
          ]
        : [],
    ),
    ...wallRooms(ctx).flatMap((area) =>
      roomPart(ctx, area, { ...roomCard(ctx, area), variant: 'tile' }),
    ),
  ];
  const right: Card[] = [
    ...part(ctx, 'thermostat', home.climate[0] ? [thermostat(home.climate[0], style)] : []),
    ...part(
      ctx,
      'security',
      secured.shown.length ? [rows(t('strategy.security'), secured.shown, moreKeys(secured))] : [],
    ),
    ...part(
      ctx,
      'people',
      people.length ? [full('people', { title: t('strategy.people'), entities: [...people] })] : [],
    ),
  ];
  return [section(...left), section(...right)];
}

export const WALL_VIEWS: readonly ViewSpec[] = [
  { key: 'wall', icon: 'fluvy:frame', title: 'strategy.home', build: wallView, when: () => true },
];
