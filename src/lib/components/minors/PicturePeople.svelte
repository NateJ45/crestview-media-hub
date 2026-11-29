<script lang="ts">
	// On a library picture or video (minors.read): who is noted as being in it, why it is held
	// from public pages (by first name), and the social media prompt. Linking is minors.manage.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, Field, IconTile, ListRow } from '../ui/index.js';
	import Icon from '../Icon.svelte';
	import Under18Mark from './Under18Mark.svelte';
	import { minorKey } from '#lib/minors.js';
	import { rise } from '#lib/motion.js';
	import type { MediaHold, MediaPerson } from '#lib/server/minors.js';

	let {
		noun,
		people,
		holds,
		roster,
		submit,
		busy = false
	}: {
		/** "picture" or "video". */
		noun: string;
		people: MediaPerson[];
		holds: MediaHold[];
		roster: string[];
		submit: SubmitFunction;
		busy?: boolean;
	} = $props();

	let pick = $state('');
	const choices = $derived([
		{ value: '', label: 'Pick a name' },
		...roster
			.filter((r) => !people.some((p) => minorKey(p.person) === minorKey(r)))
			.map((r) => ({ value: r, label: r }))
	]);
	const missing = $derived(holds.filter((h) => h.why === 'consent').map((h) => h.person));
	const named = $derived(holds.filter((h) => h.why === 'named').map((h) => h.person));
	const social = $derived(people.filter((p) => p.minorThen && !p.adultOk && p.social !== true));
	const words = (p: MediaPerson) => {
		if (!p.minorThen) return 'No under-18 permission needed.';
		if (p.adultOk) return 'Now 18 and agreed.';
		return p.website === true ? 'Website consent recorded.' : 'No website consent.';
	};
</script>

<Card sem="in-picture" title="Who is in it" figure={people.length || undefined}>
	{#if holds.length}
		<div class="held" role="status" in:rise>
			<Icon name="shield" size={20} />
			<div>
				<strong>Held from public pages.</strong>
				{#if missing.length}
					<p>No website consent for {missing.join(', ')}.</p>
				{/if}
				{#if named.length}
					<p>The words name {named.join(', ')}. Take the name out.</p>
				{/if}
			</div>
		</div>
	{/if}
	{#if social.length}
		<p class="hint">
			Before anyone posts this on social media: not agreed for {social
				.map((p) => p.person)
				.join(', ')}.
		</p>
	{/if}

	{#if people.length}
		<ul class="ui-list rows">
			{#each people as p (p.person)}
				<ListRow title={p.person} meta={words(p)}>
					{#snippet leading()}<IconTile sem="in-picture" size="sm" />{/snippet}
					{#snippet status()}
						{#if p.minorNow}<Under18Mark />{/if}
					{/snippet}
					{#snippet trailing()}
						<span class="acts">
							{#if p.minorThen && !p.minorNow && !p.adultOk && p.website !== true}
								<form method="POST" action="?/adultAgreed" use:enhance={submit}>
									<input type="hidden" name="person" value={p.person} />
									<Button type="submit" size="sm" variant="secondary" disabled={busy}>
										Now 18 and agreed
									</Button>
								</form>
							{/if}
							<form method="POST" action="?/removePerson" use:enhance={submit}>
								<input type="hidden" name="person" value={p.person} />
								<Button
									type="submit"
									size="sm"
									variant="quiet"
									disabled={busy}
									aria-label="Take {p.person} off"
								>
									Take off
								</Button>
							</form>
						</span>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{/if}

	<form class="add" method="POST" action="?/addPerson" use:enhance={submit}>
		<div class="who">
			<Field
				type="select"
				id="pp-who"
				name="person"
				label="Someone in this {noun}"
				required
				options={choices}
				bind:value={pick}
			/>
		</div>
		<Button type="submit" variant="secondary" icon="plus" disabled={busy || !pick}>Add</Button>
	</form>
	<p class="hint">
		Add anyone on the team you can recognise. If they are under 18, public pages wait for their
		website consent. Coordinators and admins only.
	</p>
</Card>

<style>
	p {
		margin: 0;
	}
	.held {
		display: flex;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
	}
	.hint {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.rows {
		margin: 0 calc(-1 * var(--s-5));
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-3);
	}
	.who {
		flex: 0 1 20rem;
		min-width: min(100%, 12rem);
	}
</style>
