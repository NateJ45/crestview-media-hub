// The last answer of a streamed read (the leaders' views on People): a load that runs again after a
// save hands the page a new promise, and the page keeps drawing the rows it has until the new ones
// arrive, so a save never flashes the list away. `settled` is false until the first answer; a read
// that failed settles on `null` (the load's own empty value).
export function latest<T>(source: () => Promise<T | null> | undefined) {
	let value = $state.raw<T | null>(null);
	let settled = $state(false);
	$effect(() => {
		const asked = source();
		if (!asked) return;
		let live = true;
		void asked.then(
			(v) => {
				if (!live) return;
				value = v;
				settled = true;
			},
			() => {
				if (!live) return;
				value = null;
				settled = true;
			}
		);
		return () => {
			live = false;
		};
	});
	return {
		get value() {
			return value;
		},
		get settled() {
			return settled;
		}
	};
}
