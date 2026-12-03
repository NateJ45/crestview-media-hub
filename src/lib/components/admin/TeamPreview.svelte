<script lang="ts">
	// "What this person sees" (DESIGN.md "What this person sees"): a read-only miniature of the
	// frame a person gets, from `previewFor` (#lib/team-preview.ts), which asks the same
	// functions the real sidebar and phone bar ask. Per workspace a small sidebar (its sections
	// and places, in the sidebar's own colours) and a small phone with its bar (the places beside
	// More, and what sits in More); beside them the plain list of what their roles let them do.
	// Nothing here is a link or a button that changes anything: the places are text, so a
	// coordinator cannot wander off into someone else's view. A group the frame gains later (the
	// Other teams group of step 3) shows here with no change: it is just another section.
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

	<div class="body">
		<div class="views">
			{#each preview.focus as v (v.id)}
				<section class="view" aria-labelledby={`tv-${v.id}`}>
					<h3 id={`tv-${v.id}`}>{v.title}</h3>
					<div class="frames">
						<div class="side" role="group" aria-label={`${v.title} sidebar`}>
							<p class="switch">{v.title}</p>
							{#each v.sections as s, n (n)}
								<p class="area">{s.label}</p>
								<ul>
									{#each s.items as i, k (k)}
										<li class="item">{i.label}</li>
									{/each}
								</ul>
							{/each}
						</div>
						<div class="phonebox">
							<div class="phone" role="group" aria-label={`${v.title} phone bar`}>
								<div class="screen" aria-hidden="true">
									<span></span><span></span><span class="short"></span>
								</div>
								<ul class="bar">
									{#each v.bar as i, k (k)}<li>{i.label}</li>{/each}
									<li class="more">More</li>
								</ul>
							</div>
							{#if v.more.length}
								<p class="area">In More</p>
								<p class="inmore">{v.more.map((i) => i.label).join(', ')}</p>
							{/if}
						</div>
					</div>
				</section>
			{/each}
		</div>

		{#if preview.can.length}
			<div class="can">
				<h3>What their roles let them do</h3>
				{#each preview.can as g (g.area)}
					<h4>{g.area}</h4>
					<ul class="plain">
						{#each g.items as it (it.key)}<li>{it.words}</li>{/each}
					</ul>
				{/each}
			</div>
		{/if}
	</div>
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
	.body {
		display: grid;
		gap: var(--s-5);
		min-width: 0;
	}
	@media (min-width: 1100px) {
		.body {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
			align-items: start;
		}
	}
	.views {
		display: grid;
		gap: var(--s-5);
		min-width: 0;
	}
	h3 {
		margin: 0 0 var(--s-3);
		font-size: var(--t-md);
	}
	h4 {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--ink2);
	}
	.frames {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--s-4);
	}
	/* The miniature sidebar: the real sidebar's colours at reading size. */
	.side {
		flex: 1 1 12rem;
		max-width: 16rem;
		min-width: 0;
		padding: var(--s-3);
		border-radius: var(--r-md);
		background: var(--chrome);
		color: var(--side-ink);
	}
	.switch {
		margin: 0 0 var(--s-2);
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-sm);
		background: var(--side-hover);
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--side-ink-strong);
	}
	.side .area {
		margin: var(--s-3) 0 var(--s-1);
		padding: 0 var(--s-2);
		font-size: var(--t-xs);
		font-weight: 700;
		color: var(--side-label);
	}
	.side ul {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.item {
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
		color: var(--side-ink);
	}
	.phonebox {
		flex: 0 1 11rem;
		min-width: 0;
	}
	.phone {
		display: grid;
		grid-template-rows: 1fr auto;
		min-height: 11rem;
		border: 2px solid var(--ln2);
		border-radius: var(--r-lg);
		background: var(--bg, var(--sf2));
		overflow: hidden;
	}
	.screen {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		padding: var(--s-3);
	}
	.screen span {
		height: 0.5rem;
		border-radius: 999px;
		background: var(--ln);
	}
	.screen .short {
		width: 55%;
	}
	.bar {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		gap: 2px;
		margin: 0;
		padding: var(--s-1);
		border-top: 1px solid var(--ln);
		background: var(--sf);
		list-style: none;
	}
	.bar li {
		padding: var(--s-1) 2px;
		overflow: hidden;
		border-radius: var(--r-sm);
		font-size: var(--t-xs);
		font-weight: 600;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--ink);
	}
	.bar .more {
		color: var(--ink2);
	}
	.phonebox .area {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-xs);
		font-weight: 700;
		color: var(--ink2);
	}
	.inmore {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.can {
		min-width: 0;
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	.can h4:first-of-type {
		margin-top: 0;
	}
	.plain {
		display: block;
		margin: 0;
		padding-left: var(--s-5);
		list-style: disc;
	}
	.plain li {
		display: list-item;
		color: var(--ink);
	}
</style>
