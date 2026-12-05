// Who may do what with the kit bag (docs/REFERENCE.md "Gear, faults and panic cards"). One place, so the
// gear pages, the shoot board and the kit actions agree. Never a role-name compare.
import { can } from '#lib/capabilities.js';
import { isKitJob } from '#lib/kit.js';

type Roles = App.Locals['roles'];

/** Taking and bringing back need Creative access AND a place on the rota (a typed guest name
 *  must never match a loan). */
export const mayTakeKit = (roles: Roles): boolean =>
	can(roles, 'shoots.read') && can(roles, 'team.enter');

/** A leader may close anyone's loan. */
export const isKitLeader = (roles: Roles): boolean => can(roles, 'gear.manage');

/** The equipment pages: AV people see everything; a Creative person sees photo and video kit. */
export const mayOpenGear = (roles: Roles, job: string): boolean =>
	can(roles, 'gear.read') || (can(roles, 'shoots.read') && isKitJob(job));

/** Creative-only readers get just the kit items on the list. */
export const onlyKit = (roles: Roles): boolean => !can(roles, 'gear.read');
