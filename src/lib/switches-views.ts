// The parts of /admin/switches (`?show=`): the hub's switches (the default), Links and checks
// (`?show=links`, was /admin/content/settings) and Booth links (`?show=booth`, was
// /admin/setup/integrations). Pure, so the page, the load and the forwards share one list.
export const SWITCH_VIEWS = ['switches', 'links', 'booth'] as const;
export type SwitchesView = (typeof SWITCH_VIEWS)[number];

export const SWITCH_VIEW_LABELS: Record<SwitchesView, string> = {
	switches: 'Switches',
	links: 'Links and checks',
	booth: 'Booth links'
};

/** The address of a part (the switches are the page's default, so no `show=`). */
export const switchesViewHref = (v: SwitchesView): string =>
	v === 'switches' ? '/admin/switches' : `/admin/switches?show=${v}`;
