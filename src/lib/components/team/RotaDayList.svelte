<script lang="ts">
	// Services by person, below 1024px (RotaGrid takes over from there): one person's Sundays as an
	// agenda, the reader's own first, and a picker for anyone else (`?who=`, read in the page from
	// data already loaded, so changing it asks the server nothing). Only what `full-rota.ts` lets
	// through reaches this: names, jobs, notes. docs/DESIGN.md "Services by person".
	import { page } from '$app/state';
	import DateTile from './DateTile.svelte';
	import { dayDate, shortDate } from '#lib/team.js';
	import type { JobTone } from '#lib/team.js';
	import { Avatar, Button, EmptyState, Field, ListRow, Sheet } from '#lib/components/ui/index.js';
	import type { RotaDay, RotaMonth, RotaPerson } from '#lib/full-rota.js';

	let {
		months,
		people,
		past = false,
		who = null
	}: {
		months: RotaMonth[];
		people: RotaPerson[];
		past?: boolean;
		/** A rota name the server found in `people`, or null. */
		who?: string | null;
	} = $props();

	const days = $derived(months.flatMap((m) => m.days));
	function hrefFor(change: Record<string, string | null>) {
		const u = new URL(page.url.href);
		for (const [k, v] of Object.entries(change)) {
			if (v) u.searchParams.set(k, v);
			else u.searchParams.delete(k);
		}
		return u.search || u.pathname;
	}
	const mine = $derived(people.find((p) => p.mine));
	const partWords = (d: RotaPerson['days'][number]) => d.jobs.join(', ');
	const partTone = (d: RotaPerson['days'][number]): JobTone | 'none' => {
		const t = d.parts.find((p) => JOBS.includes(p.tone))?.tone;
		return (t as JobTone | undefined) ?? 'none';
	};
	const JOBS = ['sound', 'pp', 'stream', 'cam', 'photo', 'video'];
	// With nobody named it starts on the reader.
	const person = $derived(people.find((p) => p.name === who) ?? (who ? undefined : mine));
	type Line =
		| { kind: 'on'; id: string; date: string; words: string; tone: JobTone | 'none'; note: string }
		| { kind: 'gap'; id: string; words: string };
	const agenda = $derived.by((): Line[] => {
		if (!person) return [];
		const on = new Map(person.days.map((d) => [d.id, d]));
		const out: Line[] = [];
		let gap: RotaDay[] = [];
		const flush = () => {
			if (!gap.length) return;
			const a = shortDate(gap[0].date);
			const b = shortDate(gap[gap.length - 1].date);
			out.push({
				kind: 'gap',
				id: `gap-${gap[0].id}`,
				words: gap.length === 1 ? `Not on ${a}` : `Not on ${a} to ${b}`
			});
			gap = [];
		};
		for (const d of days) {
			const p = on.get(d.id);
			if (!p) {
				gap.push(d);
				continue;
			}
			flush();
			out.push({
				kind: 'on',
				id: d.id,
				date: d.date,
				words: partWords(p),
				tone: partTone(p),
				note: d.note
			});
		}
		flush();
		return out;
	});
	const possessive = (name: string) => (name.endsWith('s') ? `${name}'` : `${name}'s`);

	// The picker: a search box over everyone on the rota in this span, the reader first.
	let picking = $state(false);
	let query = $state('');
	const found = $derived(
		people.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
	);
	// Nobody to show (a guest off the rota, or a name that is not on it): open the picker.
	$effect(() => {
		if (!person && matchMedia('(max-width: 1023.98px)').matches) picking = true;
	});
	// Kit links that change only the address: keep the scroll and the history entry.
	const STAY: Record<string, string> = {
		'data-sveltekit-reset': 'false',
		'data-sveltekit-replacestate': ''
	};
</script>

<div class="rdl">
	{#if person}
		<header class="phead">
			<h2 class="ptitle">{person.mine ? 'Your Sundays' : `${possessive(person.name)} Sundays`}</h2>
			<div class="cluster">
				<Button
					variant="secondary"
					size="sm"
					href={hrefFor({ view: 'weeks', who: null })}
					{...STAY}
				>
					Back to everyone
				</Button>
				<Button variant="quiet" size="sm" onclick={() => (picking = true)}>Someone else</Button>
			</div>
		</header>
		<ul class="ui-list agenda">
			{#each agenda as line (line.id)}
				{#if line.kind === 'gap'}
					<li class="gap">{line.words}</li>
				{:else}
					<li class="arow">
						<DateTile date={line.date} tone={line.tone} />
						<span class="atext">
							<span class="awords">{line.words}</span>
							<span class="ameta">{dayDate(line.date)}{line.note ? `, ${line.note}` : ''}</span>
						</span>
					</li>
				{/if}
			{/each}
		</ul>
		<EmptyState
			variant="end"
			title={past ? 'That is everything in the past year.' : 'That is everything coming up.'}
		/>
	{:else}
		<div>
			<Button variant="secondary" icon="user" onclick={() => (picking = true)}>
				Pick a person
			</Button>
		</div>
	{/if}
</div>

<Sheet bind:open={picking} title="Whose Sundays?" size="tall">
	<Field
		label="Find a person"
		id="rdl-find"
		type="search"
		hideLabel
		placeholder="Find a person"
		bind:value={query}
	/>
	<ul class="ui-list pick">
		{#each found as p (p.name)}
			<ListRow
				title={p.mine ? `${p.name} (you)` : p.name}
				size="dense"
				href={hrefFor({ view: 'person', who: p.name, date: null })}
				selected={person?.name === p.name}
				onclick={() => (picking = false)}
			>
				{#snippet leading()}<Avatar name={p.name} size={32} />{/snippet}
			</ListRow>
		{:else}
			<EmptyState variant="line" title="Nobody on the rota by that name." />
		{/each}
	</ul>
</Sheet>

<style>
	.rdl {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}

	.arow {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-phone);
		padding: var(--s-2) 0;
		color: inherit;
		text-decoration: none;
	}

	.atext {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.awords {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.ameta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* One person's agenda. */
	.ptitle {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.phead {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.gap {
		padding: var(--s-2) 0;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.pick {
		margin-top: var(--s-3);
	}
</style>
