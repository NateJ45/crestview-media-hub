<script lang="ts">
	// One open job under "Later Sundays", as one plain row: the job and service, then where it
	// stands in words (who is being asked, who fits best, or that nobody does). The row is the
	// only control: it opens the job's cover list in a sheet (GapCover), where Ask, Put in and
	// "Ask in turn" live, so nothing here writes and there is no menu to find.
	import { ListRow } from '#lib/components/ui/index.js';
	import { SLOT_INFO, serviceWords } from '#lib/admin-info.js';
	import { suggestedWords } from '#lib/cant-words.js';
	import type { GapSlot } from '#lib/server/admin-data.js';
	import { currentStep, leftWords } from '#lib/cover-cascade.js';

	let { s, now, onopen }: { s: GapSlot; now: number; onopen: () => void } = $props();

	const info = $derived(SLOT_INFO[s.slot]);
	const running = $derived(s.cascade?.status === 'running' ? s.cascade : null);
	const turnNow = $derived(running ? currentStep(running) : null);
	const open = $derived(
		s.request && (s.request.status === 'open' || s.request.status === 'answering')
			? s.request
			: null
	);
	const best = $derived(s.candidates[0] ?? null);
	const hoursLeft = (iso: string) => Math.max(0, Math.round((Date.parse(iso) - now) / 3_600_000));
	const line = $derived.by(() => {
		if (running)
			return turnNow
				? `Asking in turn: ${turnNow.name} now, ${leftWords(turnNow.expiresAt, now)}`
				: 'Asking in turn: the next person is asked in the morning';
		if (open) return `${open.asked} asked, ${hoursLeft(open.expiresAt)} hours left`;
		if (s.decline?.suggested) return suggestedWords(s.decline);
		if (best)
			return `Best fit: ${best.name}, ${best.beside ? 'still learning it' : 'trained'}, ${
				best.standby ? 'standby that day' : 'free that day'
			}`;
		return 'Nobody free and trained yet';
	});
</script>

<ListRow
	sem="need-open"
	title="{info.job}, {s.place ?? serviceWords(info.service)}"
	meta={line}
	metaLines={2}
	onclick={onopen}
	as="button"
/>
