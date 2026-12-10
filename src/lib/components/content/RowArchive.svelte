<script lang="ts">
	// Archive or bring back one item from its row in a content list, without opening it. It posts
	// to the item's own `?/archive` or `?/unarchive` action (the same writer the editor uses, which
	// re-checks the capability), then says so in a toast; Archive has Undo. Nothing is deleted.
	// DESIGN.md "Content lists and editors".
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { toast } from '#lib/toast.svelte.js';
	import Button from '../ui/Button.svelte';

	let {
		base,
		slug,
		title,
		archived = false
	}: {
		/** The list's address, such as `/admin/news`; the item lives at `<base>/<slug>`. */
		base: string;
		slug: string;
		title: string;
		archived?: boolean;
	} = $props();

	let busy = $state(false);

	async function post(action: 'archive' | 'unarchive'): Promise<void> {
		const res = await fetch(`${base}/${encodeURIComponent(slug)}?/${action}`, {
			method: 'POST',
			body: new FormData(),
			headers: { 'x-sveltekit-action': 'true' }
		});
		const out = deserialize(await res.text());
		if (out.type !== 'success') {
			const d = out.type === 'failure' ? (out.data as { message?: string } | undefined) : undefined;
			throw new Error(d?.message ?? 'That did not work. Try again.');
		}
		await invalidateAll();
	}

	async function run() {
		busy = true;
		const action = archived ? 'unarchive' : 'archive';
		try {
			await post(action);
			toast.show(
				archived
					? { message: `${title} is back.`, tone: 'ok' }
					: {
							message: `${title} archived.`,
							tone: 'ok',
							duration: 10000,
							undo: () => post('unarchive')
						}
			);
		} catch (e) {
			toast.show({ message: (e as Error).message, tone: 'error' });
		} finally {
			busy = false;
		}
	}
</script>

<Button type="button" variant="secondary" size="sm" disabled={busy} onclick={run}>
	{archived ? 'Bring back' : 'Archive'}<span class="visually-hidden"> {title}</span>
</Button>
