// What every part of the service page is given (docs/SERVICE-PAGE-PLAN.md section 3): who is
// looking, and which date. A part is `(db, viewer, day) => part`; it asks its own capability and
// leaves out of its data what the viewer may not see.
import type { AnyRole } from '#lib/capabilities.js';
import type { PageTeam } from '#lib/service-page.js';
import type { Service } from '#lib/rota-types.js';

export interface ServiceViewer {
	roles: readonly AnyRole[];
	/** The rota name ('' off the rota; the child's own while a guardian looks at a child's hub). */
	rota: string;
	/** `rota`, or `guest:<sign-in id>` for someone off the rota (`personKey`). */
	person: string;
	/** A guardian looking at a child's hub: the child's own days only. */
	acting: boolean;
}

export interface ServiceDay {
	/** yyyy-MM-dd. */
	date: string;
	/** Today in the church's time zone. */
	today: string;
	/** The rota rows for the date (more than one is possible), in rota order. */
	rows: Service[];
	/** The viewer's first team on this page, or null (the pastor). */
	team: PageTeam | null;
}
