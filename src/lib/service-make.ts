// Adding a service, copying one, and changing one: what the side panel is given (docs/REFERENCE.md
// "Making services"). Never a person: a service is copied without anyone who serves on it.

/** A service to start from: its name, times, place and numbers. */
export interface MakeSource {
	/** `<row id>|<service>`, or a template's id. */
	key: string;
	/** '' for a template. */
	date: string;
	/** What it is called in the list to pick from. */
	label: string;
	name: string;
	type: 'trad' | 'cont';
	/** Start times as a time field holds them, "19:00". */
	times: string[];
	place: string;
	placeOther: string;
	/** Job key to people. */
	counts: Record<string, number>;
	/** How many items its order has; 0 when there is none, or the person may not copy it. */
	items: number;
}

/** One service of a date, as "Change this service" opens it. */
export interface ChangeSource extends MakeSource {
	/** A service type's key; '' for a special service. */
	serviceType: string;
	/** The special service's row; '' for an ordinary one. */
	rowId: string;
	/** Runs on later dates too, so "from now on" makes sense. */
	goesOn: boolean;
	/** Its places belong to one service, so their numbers can be changed here. */
	counted: boolean;
}

export interface MakeData {
	templates: MakeSource[];
	past: MakeSource[];
	/** The asked date's services. */
	onDate: ChangeSource[];
	/** Special services already on the coming dates. */
	there: { date: string; note: string }[];
	/** Teams whose numbers this person sets. */
	teams: ('av' | 'creative')[];
	/** May start an order, so one can be brought along. */
	canOrder: boolean;
	today: string;
}

/** One line of the history of people and times. */
export interface HistoryLine {
	id: string;
	at: string;
	/** First name, or '' when it is not said. */
	by: string;
	words: string;
	/** A change that can still be undone; `act`: a title, a clear or a delete (service-acts.ts). */
	undo?: number;
	act?: boolean;
}
export interface DayHistory {
	people: HistoryLine[] | null;
	times: HistoryLine[];
}
