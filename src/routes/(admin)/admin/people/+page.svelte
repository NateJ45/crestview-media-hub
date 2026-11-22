<script lang="ts">
	// People: one row per person on the rota, the four jobs as small labelled levels, each row
	// opening that person's page.
	import { Card, EmptyState } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let q = $state('');
	const shown = $derived(
		data.people.filter((p) => p.rota.toLowerCase().includes(q.trim().toLowerCase()))
	);
	const word = (l: string) => (l === 'Trained' ? 'Trained' : l === 'Training' ? 'Learning' : '');
</script>

<AdminHeader />

<div class="dash">
	<Card class="s-12" title="Everyone on the rota" figure={`${data.people.length}`} pad="flush">
		<div class="find">
			<label class="lab" for="people-q">Find someone</label>
			<input id="people-q" class="input" type="search" bind:value={q} autocomplete="off" />
		</div>
		{#if shown.length === 0}
			<EmptyState title="Nobody by that name" icon="team" />
		{:else}
			<ul class="people">
				{#each shown as p (p.rota)}
					<li>
						<a class="row" href={`/admin/people/${encodeURIComponent(p.rota)}`}>
							<span class="name">{p.rota}</span>
							<span class="jobs">
								{#each p.jobs as j (j.job)}
									{#if word(j.level) || j.done}
										<span class="job" style:--job={`var(--${j.tone})`}>
											<span class="dot" aria-hidden="true"></span>{j.label}:
											{word(j.level) || `${j.done} of ${j.total} steps`}
										</span>
									{/if}
								{/each}
							</span>
							<Icon name="arrow-right" size={20} />
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</Card>
</div>

<style>
	.find {
		padding: 0 var(--s-5) var(--s-3);
		max-width: 420px;
	}
	.lab {
		display: block;
		font-weight: 600;
		margin-bottom: var(--s-1);
	}
	.find .input {
		width: 100%;
	}
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: grid;
		grid-template-columns: minmax(8rem, 14rem) 1fr auto;
		align-items: center;
		gap: var(--s-3);
		min-height: 60px;
		padding: var(--s-3) var(--s-5);
		border-top: 1px solid var(--ln);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--ease-out);
	}
	.row:hover {
		background: var(--sf2);
	}
	.name {
		font-weight: 700;
		font-size: var(--t-md);
		overflow-wrap: anywhere;
	}
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		color: var(--ink2);
	}
	.job {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--job);
	}
	@media (max-width: 640px) {
		.row {
			grid-template-columns: 1fr auto;
		}
		.jobs {
			grid-column: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
	}
</style>
