// The panel trainers' data shape (docs/REFERENCE.md "Panel trainers", DESIGN.md "Panel trainers").
// A panel is a simplified drawing of a piece of booth gear's front panel, in plain units, with
// every control's words in our own plain language (never the maker's text or artwork). Pure data:
// the 2D figure, the 3D view and the "Find it" drill all draw from it.

/** The kinds of control a panel can hold. */
export type ControlShape = 'button' | 'round' | 'knob' | 'fader' | 'port' | 'screen';

/** A rectangle in panel units (x and y from the top left). */
export interface PanelBox {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** A control's words: what it does, when a volunteer touches it, and what going wrong looks like. */
export interface ControlWords {
	what: string;
	sunday: string;
	wrong: string;
}

export interface PanelControl {
	/** Permanent (the drill and the settings key point at it). */
	id: string;
	/** The full name, as read by a screen reader and shown in the words. */
	label: string;
	/** What is printed on the control (default: the label). */
	short?: string;
	shape: ControlShape;
	/** The hit area: also the space the control sits in. */
	box: PanelBox;
	/** A group id (`PanelGroup.id`). */
	group: string;
	words: ControlWords;
}

/** A framed section of the panel ("Program and preview"). */
export interface PanelGroup {
	id: string;
	label: string;
	box: PanelBox;
}

export interface Panel {
	/** Permanent: it is in the address and in the "Being checked" mark's key. */
	id: string;
	/** What the unit is called in the Academy. */
	name: string;
	/** One line on what kind of gear it is, in plain words. */
	kind: string;
	/** A line on the list page. */
	line: string;
	/** The job the Academy files it under (a TrainingJob). */
	job: 'stream' | 'camera' | 'sound' | 'pro' | 'photo' | 'video';
	/** The drawing's size in panel units. */
	width: number;
	height: number;
	groups: readonly PanelGroup[];
	controls: readonly PanelControl[];
}
