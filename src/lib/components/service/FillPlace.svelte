<script module lang="ts">
	/** One open job to fill, on a date whose own page is not the one on screen. */
	export interface FillJob {
		date: string;
		rowId: string;
		/** Its open places (`placeKey`, open-jobs.ts). */
		keys: string[];
		/** The job: the panel's title. */
		job: string;
		/** The date and the service, under it. */
		where: string;
		/** What the page marks as open while the panel is ("2027-01-03|Sound|Contemporary"). */
		id: string;
	}
</script>

<script lang="ts">
	// Fills a place from a page that is not the date's own: the Services list, and "Needs you" on My
	// Schedule (DESIGN.md "Open places you can press"). `open()` shows the shared side panel at once
	// with the job and the date, reads who could take it, and draws the one list, `PickPeople`, whose
	// writes go to that date's page. The page draws `ServicePanel` itself.
	import { onDestroy, untrack } from 'svelte';
	import { seatsNamed } from '#lib/open-jobs.js';
	import { neededWords, servicePath } from '#lib/service-page.js';
	import LeadWait from './LeadWait.svelte';
	import { LeadReader } from './lead-reader.svelte.js';
	import PickPeople from './PickPeople.svelte';
	import { servicePanel } from './service-panel.svelte.js';

	let {
		stamp,
		onfilled
	}: {
		/** Changes whenever the page's data does, so names read before a save are read again. */
		stamp: unknown;
		/** `n` of its places have someone now: the page takes them off its list while its data follows. */
		onfilled?: (job: FillJob, n: number) => void;
	} = $props();

	let job = $state.raw<FillJob | null>(null);
	const reader = new LeadReader();
	const seats = $derived(job ? seatsNamed(reader.part?.seats, job.rowId, job.keys) : []);
	// Every open place of the job at once; one that someone said no to and still holds (the band) is
	// handled by itself. A place filled while the names were read is no longer one of them.
	const free = $derived.by(() => {
		const open = seats.filter((s) => !s.person);
		return open.length ? open : seats.filter((s) => s.saidNo).slice(0, 1);
	});

	export function open(j: FillJob) {
		job = j;
		servicePanel.show({
			title: j.job,
			subtitle: `${j.where}, ${neededWords(j.keys.length)}`,
			body
		});
		void reader.open(j.date);
	}
	/** The job whose panel is open, for the page to mark. */
	export const current = () => (servicePanel.open && job ? job.id : '');

	let seen: unknown;
	$effect(() => {
		const s = stamp;
		const first = seen === undefined;
		seen = s;
		untrack(() => {
			if (first) return;
			reader.stale();
			if (servicePanel.open && job) void reader.read();
		});
	});
	onDestroy(() => job && servicePanel.close());

	function done(filled = 0) {
		reader.drop();
		if (filled && job) onfilled?.(job, filled);
		servicePanel.close();
	}
</script>

{#snippet body()}
	{#if job && free.length}
		<PickPeople
			seats={free}
			all={reader.part?.seats}
			path={servicePath(job.date)}
			quick
			ondone={done}
		/>
	{:else}
		<LeadWait {reader} />
	{/if}
{/snippet}
