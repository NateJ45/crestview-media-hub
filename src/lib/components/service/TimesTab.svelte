<script lang="ts">
	// The Times tab (docs/SERVICE-PAGE-PLAN.md section 2 "Times"): the services with their rooms,
	// the band's rehearsal and run order (band readers only), then "Be there by", one row per team.
	// A leader of a team gets a Change button on that team's row only; the form opens in place and
	// the server checks the team again. The booth lamps and clock stay off this page.
	import { tick } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import type { CallTimeRow, TimesPart } from '#lib/service-times.js';

	let { times, empty }: { times: TimesPart; empty: boolean } = $props();

	let editing = $state<string | null>(null);
	let saving = $state(false);
	let draft = $state('');

	async function change(r: CallTimeRow) {
		editing = r.key;
		draft = r.value;
		await tick();
		document.getElementById(`call-${r.key}`)?.focus();
	}
	/** Closes the form and puts focus back on the Change button that opened it. */
	async function close(key: string) {
		editing = null;
		await tick();
		document.querySelector<HTMLElement>(`[data-edit="${key}"]`)?.focus();
	}
</script>

<div class="times">
	{#if empty}
		<p class="none">No service on this date.</p>
	{:else}
		{#if times.services.length}
			<section aria-labelledby="t-services">
				<h2 id="t-services">Services</h2>
				<ul class="rows">
					{#each times.services as s (s.id)}
						<li>
							<span class="name">{s.title}</span>
							<span class="val">{s.time ?? ''}</span>
							<span class="sub">{s.room}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if times.rehearsals.length}
			<section aria-labelledby="t-rehearsal">
				<h2 id="t-rehearsal">Rehearsal</h2>
				<ul class="rows">
					{#each times.rehearsals as r (r.service)}
						<li>
							<span class="name">{r.service}</span>
							<span class="val">{[r.day, r.time].filter(Boolean).join(', ')}</span>
							<span class="sub">{r.place}</span>
							{#if r.note}<p class="note">{r.note}</p>{/if}
							{#if r.run.length}
								<ol class="run" aria-label="Run order, {r.service}">
									{#each r.run as title, n (n)}<li>{title}</li>{/each}
								</ol>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<section aria-labelledby="t-there">
			<h2 id="t-there">Be there by</h2>
			<ul class="rows">
				{#each times.callTimes as r (r.key)}
					<li class="call">
						<span class="name">{r.label}</span>
						<span class="val" class:unset={!r.words}>{r.words || 'Not set yet'}</span>
						{#if r.edit && editing !== r.key}
							<span class="act">
								<Button variant="quiet" size="sm" data-edit={r.key} onclick={() => change(r)}>
									Change<span class="visually-hidden"> {r.label}</span>
								</Button>
							</span>
						{/if}
						{#if r.edit && editing === r.key}
							<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
							<form
								class="edit"
								method="post"
								action="?/callTime"
								onkeydown={(e) => {
									if (e.key === 'Escape') close(r.key);
								}}
								transition:expand
								use:busyEnhance={{
									busy: (b) => (saving = b),
									toast: true,
									after: (res) => {
										if (res.type === 'success') close(r.key);
									}
								}}
							>
								<input type="hidden" name="team" value={r.team} />
								<input type="hidden" name="version" value={r.edit.version} />
								{#if r.edit.kind === 'band'}
									<input type="hidden" name="serviceKey" value={r.edit.serviceKey} />
								{:else}
									<input type="hidden" name="serviceId" value={r.edit.serviceId} />
								{/if}
								<Field
									label="Be there by, {r.label}"
									hideLabel
									id="call-{r.key}"
									name="time"
									type="time"
									bind:value={draft}
									hint="Leave it empty to clear the time."
								/>
								<div class="buttons">
									<Button type="submit" size="sm" busy={saving}>Save</Button>
									<Button variant="quiet" size="sm" onclick={() => close(r.key)}>Cancel</Button>
								</div>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

<style>
	.times {
		display: grid;
		gap: var(--s-6);
		min-width: 0;
	}
	.none {
		margin: 0;
		color: var(--ink2);
	}
	h2 {
		margin: 0;
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows > li {
		display: grid;
		grid-template-columns: minmax(6.25rem, 0.8fr) minmax(0, 1.2fr) minmax(0, 1fr);
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.rows > li:first-child {
		border-top: 0;
	}
	.name {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	.val {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		overflow-wrap: break-word;
	}
	.val.unset {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	.note,
	.run,
	.edit {
		grid-column: 1 / -1;
	}
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.run {
		margin: 0;
		padding-inline-start: var(--s-6);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.call .act {
		justify-self: end;
	}
	.edit {
		display: grid;
		gap: var(--s-2);
		padding-block: var(--s-2);
		max-width: 24rem;
	}
	.buttons {
		display: flex;
		gap: var(--s-2);
	}
	@media (max-width: 639.98px) {
		.rows > li {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.name {
			grid-column: 1 / -1;
		}
		.sub {
			grid-column: 1 / -1;
		}
	}
</style>
