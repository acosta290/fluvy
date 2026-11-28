import type { IconRef, Tone } from '@fluvy/ui';
import type { TemplateResult } from 'lit';
import type { DaySpec } from '../details/history.js';

/**
 * What a device says of itself in the head of the details sheet that holds its card (1.27, #289): the card's own head
 * is not drawn there (`_held`), the sheet's says what it would have. A robot, a lock, an alarm and a camera are their
 * entity, read by the sheet as each kind's sheet reads its own; a printer, an appliance and a car are a device the card
 * reads, and say it themselves (`Sayer`): one device read once, by the card that knows it.
 */
export interface Said {
  /** The device's name, as the card's head says it. */
  readonly name: string;
  readonly glyph: IconRef | string;
  /** The tone its circle wears now: the neutral at rest, `off` out of reach. */
  readonly tone: Tone;
  /** What it is doing, in the card's words: its state first, then what it adds (a job, where it is). */
  readonly parts: readonly string[];
  /** The entity it is read by: the head names its area, the sheet's day is its. None where the card finds none. */
  readonly entity: string | undefined;
  /**
   * What the sheet's day draws of that entity (a number of its state in the entity's own unit), and in which tone; none
   * where it has no day worth drawing.
   */
  readonly day?: { readonly spec: DaySpec; readonly tone: Tone } | undefined;
  /** A round the card's head ends in that the sheet keeps beside its own (an appliance's power, its Unloaded). */
  readonly round?: TemplateResult | undefined;
}

/** A card that says so: the printer's, the appliance's and the car's. */
export interface Sayer {
  sheetHead(): Said | undefined;
}
