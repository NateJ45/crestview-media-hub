// Where the spot maps live (`shot-spots.ts`). On their own, so a page that only links to a map does
// not carry the drawing code with it.
export const spotsListHref = '/my/shoots/spots';
export const spotMapHref = (id: string, pick: string[] = []) =>
	`/my/shoots/spots/${id}${pick.length ? `?spots=${pick.join(',')}` : ''}`;
export const spotEditHref = (id: string) => `/admin/shoots/spots/${id}`;
