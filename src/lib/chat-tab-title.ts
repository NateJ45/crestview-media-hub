// The tab title with the chat unread count in front: "(3) Page". Pure, so a spec can pin it.
export function tabTitle(base: string, unread: number): string {
	const clean = base.replace(/^\(\d+\+?\)\s+/, '');
	if (!(unread > 0)) return clean;
	return `(${unread > 99 ? '99+' : unread}) ${clean}`;
}
