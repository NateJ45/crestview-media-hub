<script lang="ts">
	// "What this person sees" (DESIGN.md "What this person sees"): a read-only drawing of the
	// frame a person gets, from `previewFor` (#lib/team-preview.ts), which asks the same
	// functions the real sidebar and phone bar ask. Per workspace: the sidebar's sections and
	// items, the phone bar's places and what sits in More; then the plain list of what their
	// roles let them do, folded away. Nothing here is a link or a button that changes anything:
	// the places are text, so a coordinator cannot wander off into someone else's view.
	import { Badge } from '#lib/components/ui/index.js';
	import { LEVEL_LABELS, TEAM_LABELS } from '#lib/teams.js';
	import type { Preview } from '#lib/team-preview.js';

	let {
		name,
		preview,
		teams = []
	}: {
		/** Whose frame this is, for the headings. */
		name: string;
		preview: Preview;
		/** Their teams, as words ("Creative lead, from the schedule"), when the page has them. */
		teams?: { team: keyof typeof TEAM_LABELS; level: keyof typeof LEVEL_LABELS; from: string[] }[];
	} = $props();

	const count = $derived(preview.can.reduce((n, g) => n + g.items.length, 0));
</script>

<div class="tv">
	<p class="who">
		<span class="lede">{name} sees the hub like this.</span>
		<span class="badges">
			{#each preview.who as w (w)}<Badge tone="info">{w}</Badge>{/each}
			{#each teams as t (t.team)}
				<Badge>
					{TEAM_LABELS[t.team]}
					{LEVEL_LABELS[t.level].toLowerCase()}{t.from.length
						? `, ${t.from.join(' and ').toLowerCase()}`
						: ''}
				</Badge>
			{/each}
		</span>
	</p>

	{#if preview.empty}
		<p class="quiet">Nothing opens for these roles: no sidebar and no phone bar.</p>
	{/if}

	<div class="views">
		{#each preview.focus as v (v.id)}
			<section class="view" aria-labelledby={`tv-${v.id}`}>
				<h3 id={`tv-${v.id}`}>{v.title}</h3>
				<div class="cols">
					<div class="col">
						<h4>Sidebar</h4>
						{#each v.sections as s (s.label)}
							<p class="area">{s.label}</p>
							<ul>
								{#each s.items as i (i.href)}
									<li>
										<span class="place">{i.label}</span>
										{#if i.detail}<span class="detail">{i.detail}</span>{/if}
									</li>
								{/each}
							</ul>
						{/each}
					</div>
					<div class="col">
						<h4>Phone bar</h4>
						<ul class="bar">
							{#each v.bar as i (i.href)}<li class="chip">{i.label}</li>{/each}
							<li class="chip more">More</li>
						</ul>
						{#if v.more.length}
							<p class="area">In More</p>
							<ul>
								{#each v.more as i (i.href)}
									<li>
										<span class="place">{i.label}</span>
										{#if i.detail}<span class="detail">{i.detail}</span>{/if}
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				</div>
			</section>
		{/each}
	</div>

	{#if preview.can.length}
		<details class="can">
			<summary>What their roles let them do ({count})</summary>
			{#each preview.can as g (g.area)}
				<h4>{g.area}</h4>
				<ul class="plain">
					{#each g.items as it (it.key)}<li>{it.words}</li>{/each}
				</ul>
			{/each}
		</details>
	{/if}
</div>

<style>
	.tv {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		margin: 0;
	}
	.lede {
		font-weight: 600;
		color: var(--ink);
	}
	.badges {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
	.views {
		display: grid;
		gap: var(--s-4);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
	}
	.view {
		min-width: 0;
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	h3 {
		margin: 0 0 var(--s-3);
		font-size: var(--t-lg);
	}
	h4 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--ink2);
	}
	.cols {
		display: grid;
		gap: var(--s-4);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
	}
	.col {
		min-width: 0;
	}
	.area {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	ul {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		min-width: 0;
	}
	.place {
		color: var(--ink);
	}
	.detail {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.chip {
		display: inline-flex;
		padding: var(--s-1) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf2);
		font-size: var(--t-sm);
		color: var(--ink);
	}
	.chip.more {
		color: var(--ink2);
	}
	.can > summary {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink2);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.can > summary:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.can[open] > summary {
		margin-bottom: var(--s-3);
	}
	.can h4 {
		margin-top: var(--s-3);
	}
	.plain {
		list-style: disc;
		padding-left: var(--s-5);
		display: block;
	}
	.plain li {
		display: list-item;
		color: var(--ink);
	}
</style>
