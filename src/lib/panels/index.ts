// The panel registry (docs/REFERENCE.md "Panel trainers"): every panel the Academy can open at
// /my/learn/panels/<id>. A new panel is one file here plus its id in PANEL_IDS (the id is also its
// "Being checked" key in Hub settings, `panel-<id>`). Pure.
import { ATEM_SDI_PRO_ISO } from './atem-sdi-pro-iso.js';
import type { Panel, PanelControl, PanelGroup } from './types.js';

export type { Panel, PanelBox, PanelControl, PanelGroup, ControlShape } from './types.js';

/** Every panel id, as literals so the settings key type can follow it. One list, kept in gear.ts. */
import { PANEL_IDS } from '../gear.js';
export { PANEL_IDS };
export type PanelId = (typeof PANEL_IDS)[number];

export const PANELS: readonly Panel[] = [ATEM_SDI_PRO_ISO];

export const panelById = (id: string): Panel | undefined => PANELS.find((p) => p.id === id);

/** The Hub settings key of a panel's "Being checked" mark. */
export const panelCheckedKey = <I extends string>(id: I): `panel-${I}` => `panel-${id}`;

export const controlOf = (panel: Panel, id: string): PanelControl | undefined =>
	panel.controls.find((c) => c.id === id);

export const groupOf = (panel: Panel, id: string): PanelGroup | undefined =>
	panel.groups.find((g) => g.id === id);

/** The panel's controls, by group, in the panel's group order. */
export const controlsByGroup = (panel: Panel): { group: PanelGroup; controls: PanelControl[] }[] =>
	panel.groups
		.map((group) => ({ group, controls: panel.controls.filter((c) => c.group === group.id) }))
		.filter((g) => g.controls.length);

/** The smallest the drawing is shown, in CSS px per panel unit (it scrolls sideways below this). */
export const MIN_SCALE = 0.64;
/** With a mouse the face may shrink further, to 40px controls, so it fits a laptop window. */
export const MOUSE_SCALE = 0.556;
/** A fingertip's hit area in CSS px (WCAG 2.2, 2.5.8). */
export const HIT_PX = 44;
