<script lang="ts">
	// "What this person sees" (DESIGN.md "What this person sees"): a read-only miniature of the
	// frame a person gets, from `previewFor` (#lib/team-preview.ts), which asks the same
	// functions the real sidebar and phone bar ask. Per workspace a small sidebar (its sections
	// and places, in the sidebar's own colours) and a small phone with its bar (the places beside
	// More, and what sits in More); beside them the plain list of what their roles let them do.
	// Nothing here is a link or a button that changes anything: the places are text, so a
	// coordinator cannot wander off into someone else's view. Two frames: "Today (Team focus
	// off)" and "With Team focus on" (the person's own Show everything choice applies), as a
	// switch; the one the hub is showing now is marked. Under them the home modules this kind
	// of home has, in order, so the personas can be checked before focus is turned on.
	import { Badge, Segmented } from '#lib/components/ui/index.js';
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
		/** Their teams, as words ("Creative leader, from the schedule"), when the page has them. */
		teams?: { team: keyof typeof TEAM_LABELS; level: keyof typeof LEVEL_LABELS; from: string[] }[];
	} = $props();

	const uid = $props.id();
	let pick = $state<'off' | 'on' | null>(null);
	const mode = $derived(pick ?? (preview.live ? 'on' : 'off'));
	const shown = $derived(mode === 'on' ? preview.focus : preview.views);
	// Focus changes nothing for some people (no team, or Show everything): say so, no switch.
	const differs = $derived(JSON.stringify(preview.views) !== JSON.stringify(preview.focus));
	const PERSONA_WORDS: Record<string, string> = {
		coordinator: 'a leader home',
		avCreative: 'an AV and Creative home',
		av: 'an AV home',
		creative: 'a Creative home with Sundays',
		social: 'a Creative home for social posting',
		youth: 'a Youth home',
		other: 'the general home'
	};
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

	{#if differs}
		<div class="modes">
			<Segmented
				name={`tv-mode-${uid}`}
				legend="Which frame to show"
				value={mode}
				options={[
					{ value: 'off', label: 'Today (Team focus off)' },
					{ value: 'on', label: 'With Team focus on' }
				]}
				onchange={(v) => (pick = v === 'on' ? 'on' : 'off')}
			/>
			<p class="quiet">
				{preview.live ? 'Team focus is on in the hub now.' : 'Team focus is off in the hub now.'}
			</p>
		</div>
	{:else if preview.views.some((v) => v.id === 'team' || v.id === 'guest')}
		<p class="quiet">
			{preview.showsEverything
				? 'Team focus changes nothing here: they show everything.'
				: 'Team focus changes nothing here: they have no team yet.'}
		</p>
	{/if}

	<div class="body">
		<div class="views">
			{#each shown as v (v.id)}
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
							{#if v.other.length}
								<p class="area">Other teams</p>
								<ul>
									{#each v.other as i, k (k)}
										<li class="item dim">{i.label}</li>
									{/each}
								</ul>
							{/if}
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
							{#if v.other.length}
								<p class="area">Other teams</p>
								<p class="inmore">{v.other.map((i) => i.label).join(', ')}</p>
							{/if}
						</div>
					</div>
				</section>
			{/each}
		</div>

		{#if preview.home || preview.can.length}
			<div class="side-col">
				{#if preview.home}
					<div class="can">
						<h3>Their home, top to bottom</h3>
						<p class="quiet small">
							{name} gets {PERSONA_WORDS[preview.home.persona] ?? 'a home'}. A card with nothing to
							say that day is left out.
						</p>
						<ol class="plain">
							{#each preview.home.modules as m (m.id)}<li>{m.title}</li>{/each}
						</ol>
					</div>
				{/if}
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
		{/if}
	</div>
</div>

<style>
	.tv {
		container: tv / inline-size;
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
		font-weight: var(--w-semi);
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
	.small {
		font-size: var(--t-sm);
		margin-bottom: var(--s-2);
	}
	.modes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
	}
	.side-col {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.item.dim {
		opacity: 0.65;
	}
	.body {
		display: grid;
		gap: var(--s-5);
		min-width: 0;
	}
	@container tv (min-width: 40rem) {
		.side-col {
			grid-template-columns: repeat(2, minmax(0, 1fr));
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
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	/* The sidebar and the phone side by side at reading size, using the card's width; stacked
	   full width on a phone. Labels are never cut: a bar place wraps to a second line. */
	.frames {
		display: grid;
		grid-template-columns: 1fr;
		align-items: start;
		gap: var(--s-4);
	}
	@container tv (min-width: 40rem) {
		.frames {
			grid-template-columns: minmax(15rem, 20rem) minmax(0, 28rem);
			justify-content: start;
			gap: var(--s-6, var(--s-5));
		}
	}
	/* The miniature sidebar: the real sidebar's colours at reading size. */
	.side {
		min-width: 0;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--chrome);
		color: var(--side-ink);
	}
	.switch {
		margin: 0 0 var(--s-2);
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-sm);
		background: var(--side-hover);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--side-ink-strong);
	}
	.side .area {
		margin: var(--s-3) 0 var(--s-1);
		padding: 0 var(--s-2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--side-label);
	}
	.side ul {
		display: grid;
		gap: var(--s-h);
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
		min-width: 0;
	}
	.phone {
		display: grid;
		grid-template-rows: 1fr auto;
		min-height: 14rem;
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
		border-radius: var(--r-pill);
		background: var(--ln);
	}
	.screen .short {
		width: 55%;
	}
	.bar {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		gap: var(--s-h);
		margin: 0;
		padding: var(--s-1);
		border-top: 1px solid var(--ln);
		background: var(--sf);
		list-style: none;
	}
	.bar li {
		display: grid;
		place-items: center;
		padding: var(--s-2) var(--s-h);
		border-radius: var(--r-sm);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		text-align: center;
		overflow-wrap: anywhere;
		color: var(--ink);
	}
	.bar .more {
		color: var(--ink2);
	}
	.phonebox .area {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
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
		border-radius: var(--r-sm);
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
	ol.plain {
		list-style: decimal;
	}
</style>
