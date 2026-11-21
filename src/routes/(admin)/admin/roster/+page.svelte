<script lang="ts">
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const prefLabels: [keyof (typeof data.people)[number]['prefs'], string][] = [
		['fav', 'Likes'],
		['never', 'Never'],
		['notRunning', 'Not running'],
		['with', 'Pair with'],
		['notWith', 'Not with']
	];
	const onRota = $derived(data.people.filter((p) => p.status === 'On rota').length);
</script>

<div class="page-wrap">
	<p class="adm-muted count">
		{data.people.length} people on the Roster, {onRota} on rota. Phone numbers stay in the Sheet.
	</p>
	<ul class="cards">
		{#each data.people as p (p.rota)}
			<li class="adm-card person">
				<div class="top">
					<span class="swatch" style:background={p.colour || 'var(--ln)'} aria-hidden="true"></span>
					<h2>{p.rota}</h2>
					<span class="status" class:paused={p.status !== 'On rota'}>{p.status}</span>
				</div>
				<dl>
					<div>
						<dt>Full name</dt>
						<dd>{p.full}</dd>
					</div>
					{#if p.email}<div>
							<dt>Email</dt>
							<dd><a href="mailto:{p.email}">{p.email}</a></dd>
						</div>{/if}
					<div>
						<dt>Best way to reach</dt>
						<dd>{p.best || 'Not set'}</dd>
					</div>
					<div>
						<dt>Services</dt>
						<dd>{p.services || 'Not set'}</dd>
					</div>
					<div>
						<dt>Most a month</dt>
						<dd>{p.maxPerMonth || 'Not set'}</dd>
					</div>
					{#if p.until}<div>
							<dt>Paused until</dt>
							<dd>{fmtDay(p.until)}</dd>
						</div>{/if}
					{#each prefLabels as [k, label] (k)}
						{#if p.prefs[k]}<div>
								<dt>{label}</dt>
								<dd>{p.prefs[k]}</dd>
							</div>{/if}
					{/each}
				</dl>
			</li>
		{/each}
	</ul>
</div>

<style>
	.count {
		margin-bottom: 16px;
	}
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 16px;
	}
	@media (min-width: 1024px) {
		.cards {
			grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr));
			gap: 20px;
		}
	}
	.top {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.swatch {
		width: 18px;
		height: 18px;
		border-radius: 6px;
		border: 1px solid var(--ln);
	}
	.person h2 {
		flex: 1;
	}
	.status {
		font-size: 15px;
		font-weight: 700;
		color: var(--sound);
		background: var(--soundbg);
		padding: 2px 10px;
		border-radius: 999px;
	}
	.status.paused {
		color: var(--ink3);
		background: var(--avatar);
	}
	dl {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	dl div {
		display: flex;
		flex-wrap: wrap;
		gap: 0 12px;
	}
	dt {
		color: var(--ink3);
		min-width: 9rem;
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
		min-width: 0;
	}
</style>
