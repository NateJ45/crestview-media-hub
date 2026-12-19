// The one writer of `service_history` (migration 0247): a change's before and after where no other
// history keeps them ("be there by" times; Photo and Video;
// an answer a leader wrote down, `field` `answer:<place>`). Read by service-page/history.ts, for
// that team's leaders only.
export const serviceHistoryRow = (
	db: D1Database,
	h: {
		at: string;
		who: string;
		serviceId: string;
		team: string;
		/** `callTime`, or a slot key. */
		field: string;
		was: string;
		is: string;
	}
): D1PreparedStatement =>
	db
		.prepare(
			`INSERT INTO service_history (at, who, service_id, team, field, old_value, new_value)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
		)
		.bind(h.at, h.who, h.serviceId, h.team, h.field, h.was, h.is);
