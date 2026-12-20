// Which orders a date can hold: one for each service on its rota rows, or a special row's own. Pure.
import { serviceName } from './catalog.js';
import type { Service } from './rota-types.js';
import { SPECIAL_SERVICE } from './service-order.js';
import { servicesOn } from './slots.js';

/** One order a date can hold: a service on a row, or the row's special. */
export interface OrderTarget {
	serviceId: string;
	/** The catalogue id, or `special`. */
	service: string;
	title: string;
	/** The row's date (yyyy-MM-dd). */
	date: string;
	special: boolean;
}

/** Every order the date's rows can hold, earliest service first: a special row holds one, a usual row one per service. */
export function targetsOf(rows: readonly Service[]): OrderTarget[] {
	return rows.flatMap((r): OrderTarget[] =>
		r.special
			? [
					{
						serviceId: r.id,
						service: SPECIAL_SERVICE,
						title: r.note || 'Special service',
						date: r.date.slice(0, 10),
						special: true
					}
				]
			: servicesOn(r.slots, r.date).map((name) => ({
					serviceId: r.id,
					service: name,
					title: serviceName(name, r.date),
					date: r.date.slice(0, 10),
					special: false
				}))
	);
}
