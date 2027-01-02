<script module lang="ts">
	/** One open job to fill, on a date whose own page is not the one on screen. */
	export interface FillJob {
		date: string;
		rowId: string;
		/** Its open places (`placeKey`, open-jobs.ts). */
		keys: string[];
		/** The job: the panel's title. */
		job: string;
		/** "Sun, Jan 3": under the title, and in what the toast says. */
		day: string;
		/** "Contemporary", "All day", or '' where the day has one service. */
		at: string;
		/** What the page marks as open while the panel is ("2027-01-03|Sound|Contemporary"). */
		id: string;
	}
</script>

<script lang="ts">
	// Fills a place from a page that is not the date's own: the Services list, and "Needs you" on My
	// Schedule (DESIGN.md "Open places you can press"). `open()` shows the shared side panel at once
	// with the job and the date, reads who could take it, and draws the one list, `PickPeople`, whose
	// writes go to that date's page. The page draws `ServicePanel` itself.
	import { onDestroy, onMount, untrack } from 'svelte';
	import { Late } from '#lib/late.svelte.js';
	import { DUR } from '#lib/motion.js';
	import { firstNames, seatsNamed } from '#lib/open-jobs.js';
	import { reloadPage } from '#lib/reload.js';
	import { neededWords, servicePath } from '#lib/service-page.js';
	import LatePart from './LatePart.svelte';
	import LeadWait from './LeadWait.svelte';
	import { LeadReader } from './lead-reader.svelte.js';
	import { servicePanel } from './service-panel.svelte.js';

	let {
		stamp,
		ahead = false,
		onfilled
	}: {
		/** Changes whenever the page's data does, so names read before a save are read again. */
		stamp: unknown;
		/** The page has a place this person can fill: the list's code comes before they press. */
		ahead?: boolean;
		/** `n` of its places have someone now: the page takes them off its list while its data follows. */
		onfilled?: (job: FillJob, n: number) => void;
	} = $props();

	const list = new Late(() => import('./PickPeople.svelte'));
	onMount(() => {
		if (ahead) list.soon();
	});

	let job = $state.raw<FillJob | null>(null);
	const reader = new LeadReader();
	const seats = $derived(job ? seatsNamed(reader.part?.seats, job.rowId, job.keys) : []);
	// Every open place of the job at once; one that someone said no to and still holds (the band) is
	// handled by itself. A place filled while the names were read is no longer one of them.
	const free = $derived.by(() => {
		const open = seats.filter((s) => !s.person);
		return open.length ? open : seats.filter((s) => s.saidNo).slice(0, 1);
	});

	// Somebody else filled it since the page was read: say who, and read the page again, once.
	const taken = $derived(free.length ? '' : firstNames(seats.map((s) => s.person)));
	let told: FillJob | null = null;
	$effect(() => {
		if (!taken || reader.phase !== 'ready' || told === job) return;
		told = job;
		void reloadPage();
	});

	export function open(j: FillJob) {
		job = j;
		list.now();
		servicePanel.show({
			title: j.job,
			subtitle: [j.day, j.at, neededWords(j.keys.length)].filter(Boolean).join(', '),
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
		// The job that was pressed is folding away: focus goes to its row once it has gone.
		if (filled) setTimeout(() => servicePanel.settle(), DUR.move * 2);
	}
</script>

{#snippet body()}
	{#if job && free.length}
		{@const j = job}
		<LatePart late={list}>
			{#snippet children(m)}
				<m.default
					seats={free}
					all={reader.part?.seats}
					path={servicePath(j.date)}
					on="{j.job}, {j.day}"
					quick
					ondone={done}
				/>
			{/snippet}
		</LatePart>
	{:else if job && taken}
		<p>{taken} {seats.length > 1 ? 'are' : 'is'} on it now.</p>
		<p><a href={servicePath(job.date)}>Open {job.day}</a></p>
	{:else}
		<LeadWait {reader} />
	{/if}
{/snippet}
