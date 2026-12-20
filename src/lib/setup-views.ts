// The parts of /admin/setup (`?show=`): the services, times and places (the default) and the
// teams' Jobs (`?show=jobs`, was /admin/setup/jobs). Pure, so the page, the load and the forward
// share one list.
export const SETUP_VIEWS = ['services', 'jobs'] as const;
export type SetupView = (typeof SETUP_VIEWS)[number];

export const SETUP_VIEW_LABELS: Record<SetupView, string> = {
	services: 'Services and places',
	jobs: 'Jobs'
};

/** The address of a part (the services are the page's default, so no `show=`). */
export const setupViewHref = (v: SetupView): string =>
	v === 'services' ? '/admin/setup' : `/admin/setup?show=${v}`;
