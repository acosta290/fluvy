// the dashboards' words first: they are here before anything in the strategy's chunk says them
import './english.js';
import { lookHandle, type HomeAssistant } from '@fluvy/core';
import { APPLIANCES_PATH, applianceSections, appliancesView } from './appliances.js';
import { moreHost } from './caps.js';
import { buildContext, framed, withCards } from './context.js';
import { arranged, editOf, ownViews, pinned, tuned } from './edit.js';
import { flowed, HELLO_HEIGHT } from './layout.js';
import { roomSections, roomView } from './rooms.js';
import { HOME_TEMPLATE, templateOf, viewsOf, type RoomLink, type Template } from './templates.js';
import type {
  DashboardEdit,
  FluvyStrategyConfig,
  MoreHost,
  Part,
  StrategyContext,
  View,
  ViewSpec,
} from './types.js';

/** How long a browser's first visit waits for the house's settings before its dashboard is built without them, in ms. */
const SETTLE = 1500;

/**
 * An automatic dashboard: the template its type names, built from the house. Fetched when a dashboard asks. A browser
 * on its first visit keeps no copy of the house's settings yet, and a dashboard is built once: it waits for Home
 * Assistant's answer, never long, so the rooms stand in the house's order from the first frame (1.21, #189).
 */
export async function generate(
  config: FluvyStrategyConfig,
  hass: HomeAssistant,
): Promise<{ views: View[] }> {
  await Promise.race([
    lookHandle()?.settled(),
    new Promise<void>((resolve) => setTimeout(resolve, SETTLE)),
  ]);
  return generateWith(templateOf(config.type) ?? HOME_TEMPLATE, config, hass);
}

/** A tab as the dashboard names it: its words and its icon, the person's where they gave their own (#331). */
type Tab = Omit<ViewSpec, 'title' | 'name'> & { readonly title: string };

/** A template's view as the dashboard names it: in the person's words and icon (`edit`, #331), else the house's. */
const tabOf = (spec: ViewSpec, ctx: StrategyContext, edit: DashboardEdit): Tab => {
  const own = edit.views?.[spec.key];
  return {
    key: spec.key,
    title: own?.title ?? spec.name ?? ctx.t(spec.title),
    icon: own?.icon ?? spec.icon,
    build: spec.build,
    ...(spec.when ? { when: spec.when } : {}),
  };
};

/**
 * The views of the person's own (#331), after the template's where it has tabs (a wall has none): what they added to
 * each and what it shows of other views, laid out in the template's columns; one with nothing yet still stands, for
 * them to fill.
 */
const ownTabs = (edit: DashboardEdit, template: Template): Tab[] =>
  ownViews(edit, template).map(({ path, title, icon }) => ({
    key: path,
    title,
    icon,
    build: (ctx) => flowed(ctx, [], [], template.columns),
    when: () => true,
  }));

/**
 * The rooms a template opens from its tabs (`paths`), each way back in the words the person gave the tab it leads to
 * (#331), else the template's ("All rooms").
 */
const roomLinks = (
  template: Template,
  ctx: StrategyContext,
  edit: DashboardEdit,
  paths: readonly string[],
): RoomLink[] =>
  (template.rooms?.(ctx, paths) ?? []).map((link) => {
    const title = edit.views?.[link.back.path.slice(ctx.base.length + 1)]?.title;
    return title ? { ...link, back: { ...link.back, title } } : link;
  });

/** A view a part can be taken from: what its lists' way back says of it, and what builds its parts on a host. */
interface Source {
  readonly title: string;
  readonly icon: string;
  readonly build: (ctx: StrategyContext) => unknown;
}

/**
 * The views of a template's dashboard a part can be taken from, by their paths: its tabs, its rooms' pages, every
 * appliance's. All but the views the dashboard's own options leave out (`left`: its `hide`), which are no views of
 * it — Customise lists none of their cards; a view a person hid in Customise still gives its parts.
 */
function sourcesOf(
  template: Template,
  ctx: StrategyContext,
  edit: DashboardEdit,
  left: ReadonlySet<string>,
): Map<string, Source> {
  const specs = viewsOf(template, ctx)
    .map((spec) => tabOf(spec, ctx, edit))
    .filter((spec, index) => index === 0 || !left.has(spec.key));
  const sources = new Map<string, Source>();
  for (const { key, title, icon, build } of specs) sources.set(key, { title, icon, build });
  // every room the template opens from those tabs, whichever of them a person hid
  const tabs = specs.map((spec) => spec.key);
  for (const { area, back } of roomLinks(template, ctx, edit, tabs))
    sources.set(`room-${area.area_id}`, {
      title: area.name,
      icon: area.icon ?? 'fluvy:home',
      build: (on) => roomSections(on, area, back, template.columns),
    });
  if (template.appliances)
    sources.set(APPLIANCES_PATH, {
      title: ctx.t('strategy.appliances'),
      icon: 'fluvy:washer',
      build: (on) => applianceSections(on, on.home.applianceDevices, template.columns),
    });
  return sources;
}

/** A dashboard's `edit` with one part shown, whatever the person did with it on its own view. */
const showing = (edit: DashboardEdit, id: string): DashboardEdit => ({
  ...edit,
  cards: { ...edit.cards, [id]: { ...edit.cards?.[id], hidden: false } },
});

/**
 * A template's dashboard: its views built from the house (the first always, the others when the house has what they
 * show and the configuration keeps them), each framed; then a subview per room the template opens, the one of every
 * appliance its Home leads to, and the ones the views' capped lists open (#78), each under the view it leads back to.
 * What a person changed on it (`edit`, #170) is laid over it as it is built: a view hidden or moved among the tabs, a
 * view's parts in their order, their own cards after them, and after those the parts of other views it shows as well
 * (`also`, #188), each built a second time on its own view; a tab in their words and icon, which what opens from it
 * says on its way back, and views of their own after the template's (#331). `built` gathers the views as they were
 * built, each with its parts (Customise lists them).
 */
export async function generateWith(
  template: Template,
  config: FluvyStrategyConfig,
  hass: HomeAssistant,
  base?: string,
  built?: MoreHost[],
): Promise<{ views: View[] }> {
  const made = await buildContext(config, hass, base);
  // a template without the greeting opens its columns with nothing
  const ctx = template.header === 'hello' ? made : { ...made, header: 0 };
  const edit = editOf(config.edit);
  const hidden = new Set([
    ...(config.hide ?? []),
    ...Object.keys(edit.views ?? {}).filter((path) => edit.views?.[path]?.hidden === true),
  ]);
  /** The views a part can be taken from: read the first time a view takes one. */
  let sources: Map<string, Source> | undefined;
  /** The subviews the lists among the parts taken open, each from the view that shows it. */
  const opened: View[] = [];
  /**
   * The parts of other views a view shows as well (`edit.views.<path>.also`), each under its id there (`also:<id>`):
   * its own view is built again on a host of its own, where the part shows whatever the person did with it there,
   * and its cards are taken from that, with the options the person gave it here over them (a title of its own on
   * this view). One the dashboard does not have (a room that was deleted, an id of the view itself) is a part without
   * cards: it keeps its place and draws nothing.
   */
  const takenBy = (path: string, title: string, icon: string): Part[] => {
    const also = edit.views?.[path]?.also;
    const ids = Array.isArray(also) ? also.filter((id) => typeof id === 'string') : [];
    return [...new Set<string>(ids)].map((id) => {
      const part = `also:${id}`;
      const cut = id.indexOf('/');
      const from = id.slice(0, cut);
      sources ??= sourcesOf(template, ctx, edit, new Set(config.hide ?? []));
      const source = from === path ? undefined : sources.get(from);
      if (!source) return { id: part, cards: [] };
      const more = moreHost(from, source.title, source.icon, template.columns, showing(edit, id), {
        on: { path, title, icon },
      });
      source.build({ ...ctx, more });
      const cards = more.parts.find((p) => p.id === id.slice(cut + 1))?.cards ?? [];
      opened.push(
        ...more.views.filter((view) =>
          cards.some((card) => card['more_path'] === `${ctx.base}/${view.path}`),
        ),
      );
      const own = edit.cards?.[`${path}/${part}`]?.options;
      return { id: part, cards: cards.map((card) => tuned(cards, card, own)) };
    });
  };
  const order = ({ key }: { readonly key: string }): unknown => edit.views?.[key]?.order;
  const specs = [
    ...viewsOf(template, ctx).map((spec) => tabOf(spec, ctx, edit)),
    ...ownTabs(edit, template),
  ].filter((spec, index) => index === 0 || !hidden.has(spec.key));
  // the view the greeting stands on where it is the first's alone (`greeting: first`): the first of the tabs in the
  // person's order, told before they are built
  const leads =
    ctx.greeting === 'first' && template.header === 'hello'
      ? pinned(specs, order)[0]?.key
      : undefined;
  /**
   * A view's host: what it is built on (the parts it takes from other views, the greeting's height over its first
   * column where it leads), kept for whoever asked for them, a view built again as it was built last.
   */
  const hostOf = (
    path: string,
    title: string,
    icon: string,
    lead = false,
    taken: readonly Part[] = takenBy(path, title, icon),
  ): MoreHost => {
    const more = moreHost(path, title, icon, template.columns, edit, {
      taken,
      ...(lead ? { lead: HELLO_HEIGHT } : {}),
    });
    const at = built?.findIndex((host) => host.path === path) ?? -1;
    if (built && at >= 0) built[at] = more;
    else built?.push(more);
    return more;
  };
  /** A tab built on its host, under the greeting where it leads (`taken`: what it took from others already). */
  const build = (spec: Tab, lead: boolean, taken?: readonly Part[]) => {
    const more = hostOf(spec.key, spec.title, spec.icon, lead, taken);
    return { spec, more, sections: withCards(arranged(more, spec.build({ ...ctx, more }))) };
  };
  let kept = pinned(
    specs
      .map((spec) => build(spec, spec.key === leads))
      .filter(
        ({ spec, sections }, index) =>
          index === 0 || (spec.when ? spec.when(ctx) : sections.length > 0),
      ),
    ({ spec }) => order(spec),
  );
  // the tab put first held nothing and gave its place: the one that stands first now is built again under the greeting
  const [first] = kept;
  if (leads && first && first.spec.key !== leads)
    kept = [build(first.spec, true, first.more.taken), ...kept.slice(1)];
  const views = kept.map(({ spec, sections }): View => ({
    title: spec.title,
    icon: spec.icon,
    path: spec.key,
    type: 'sections',
    max_columns: template.columns,
    sections,
  }));
  const framedViews = views.map((view) => framed(view, ctx, views, template));
  // a subview per room that is no tab: reached from a room's card, with the same frame
  const rooms = roomLinks(
    template,
    ctx,
    edit,
    views.map((view) => view.path),
  ).map(({ area, back }) => {
    const more = hostOf(`room-${area.area_id}`, area.name, area.icon ?? 'fluvy:home');
    return { view: roomView({ ...ctx, more }, area, template.columns, back), more };
  });
  const appliances =
    template.appliances && ctx.home.applianceDevices.length
      ? [framed(appliancesView(ctx, template.columns, hostOf), ctx, views, template)]
      : [];
  const lists = [...[...kept, ...rooms].flatMap(({ more }) => more.views), ...opened];
  return {
    views: [
      ...framedViews,
      ...rooms.map(({ view }) => framed(view, ctx, views, template)),
      ...appliances,
      ...lists.map((view) => framed(view, ctx, views, template)),
    ],
  };
}
