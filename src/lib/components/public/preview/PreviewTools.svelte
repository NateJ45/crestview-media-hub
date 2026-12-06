<script lang="ts">
	// Five more hub screens for the "Inside the app" explorer, drawn from placeholder data and
	// sharing one small stylesheet: Your Sundays ("I'll be there"), Can't make it (who could
	// cover), Live Sunday (the order on everyone's phone), Something's wrong (a quick card) and a
	// practice drill (find the control). Presentational only: no data, no stores. Lamps carry a
	// word, "Not yet" is neutral, and nothing here pulses.
	import Icon from '#lib/components/Icon.svelte';
	import { demoSunday, previewFixture } from '#lib/content/preview-fixture.js';

	let { kind }: { kind: 'sundays' | 'cover' | 'live' | 'help' | 'practice' | 'welcome' } = $props();
	const f = previewFixture;
</script>

<div class="s">
	{#if kind === 'welcome'}
		<header>
			<p class="eyebrow"><Icon name="heart" size={13} />{f.welcome.eyebrow}</p>
			<h3>{f.welcome.title}</h3>
			<p class="sub">{demoSunday(f.welcome.weeks)}</p>
		</header>
		<ul class="rows">
			{#each f.welcome.rows as r (r.text)}
				<li class="tile numbered">
					<span class="n"><Icon name={r.icon} size={12} /></span>{r.text}
				</li>
			{/each}
		</ul>
		<p><span class="btn">{f.welcome.button}</span></p>
		<p class="note">{f.welcome.foot}</p>
	{:else if kind === 'sundays'}
		<header>
			<h3>{f.sundays.title}</h3>
			<p class="sub">{f.sundays.sub}</p>
		</header>
		<ul class="rows">
			{#each f.sundays.items as d (d.weeks)}
				<li class="tile">
					<p class="row1">
						<span class="date">{demoSunday(d.weeks)}</span><span class="quiet">{d.service}</span>
					</p>
					<p class="job"><Icon name={d.icon} size={13} />{d.job}</p>
					{#if d.yes}
						<p class="yes"><Icon name="check" size={12} stroke={3} />{f.sundays.yesWord}</p>
					{:else}
						<p class="row1">
							<span class="btn">{f.sundays.button}</span><span class="quiet">
								{f.sundays.notYet}
							</span>
						</p>
					{/if}
				</li>
			{/each}
		</ul>
		<p class="tile cal"><Icon name="calendar" size={14} />{f.sundays.calendar}</p>
		<p class="link">{f.sundays.cant}</p>
	{:else if kind === 'cover'}
		<header>
			<h3>{f.cover.title}</h3>
			<p class="sub">{demoSunday(f.cover.weeks)} · {f.cover.job}</p>
		</header>
		<section class="group">
			<h4>{f.cover.heading}</h4>
			<ul class="rows">
				{#each f.cover.people as p (p.name)}
					<li class="tile person">
						<span class="face" aria-hidden="true">{p.name[0]}</span>
						<span class="name">{p.name}</span>
						<span class="chip">{p.state}</span>
					</li>
				{/each}
			</ul>
		</section>
		<section class="group">
			<h4>{f.cover.nextHeading}</h4>
			<ol class="rows">
				{#each f.cover.next as line, i (i)}
					<li class="tile numbered"><span class="n">{i + 1}</span>{line}</li>
				{/each}
			</ol>
		</section>
		<p class="note">{f.cover.foot}</p>
	{:else if kind === 'live'}
		<header>
			<p class="lamp"><span class="dot"></span>{f.live.lamp}</p>
			<h3>{f.live.title}</h3>
			<p class="sub">{f.live.following}</p>
		</header>
		<ol class="rows">
			{#each f.live.items as it (it.title)}
				<li class="tile order {it.state}">
					<span class="name">{it.title}</span>
					<span class="chip">{f.live.stateWords[it.state]}</span>
				</li>
			{/each}
		</ol>
	{:else if kind === 'help'}
		<header>
			<p class="eyebrow"><Icon name="help" size={13} />{f.help.eyebrow}</p>
			<h3>{f.help.title}</h3>
		</header>
		<ol class="rows">
			{#each f.help.steps as step, i (i)}
				<li class="tile numbered"><span class="n">{i + 1}</span>{step}</li>
			{/each}
		</ol>
		<div class="tile grab">
			<p class="quiet">{f.help.grabLabel}</p>
			<p class="name"><Icon name="team" size={14} />{f.help.grab}</p>
		</div>
	{:else}
		<header>
			<p class="row1">
				<span class="eyebrow"><Icon name="target" size={13} />{f.practice.eyebrow}</span>
				<span class="quiet">{f.practice.round}</span>
			</p>
			<h3 class="q">{f.practice.question}</h3>
		</header>
		<div class="desk tile">
			{#each f.practice.faders as level, i (i)}
				<span class="ch" class:picked={i === f.practice.picked}>
					<span class="slot"><span class="cap" style:bottom="{level}%"></span></span>
					<span class="lbl">{f.practice.labels[i]}</span>
				</span>
			{/each}
		</div>
		<div class="tile">
			<p class="yes"><Icon name="check" size={12} stroke={3} />{f.practice.answer}</p>
			<p class="note">{f.practice.why}</p>
		</div>
	{/if}
</div>

<style>
	.s {
		display: grid;
		align-content: start;
		gap: 4cqw;
		height: 100%;
		padding: var(--ps-pad);
		padding-top: 9cqw;
		box-sizing: border-box;
		/* Sized here, against the phone (the frame's own size is measured against the page). */
		font-size: var(--ps-text);
	}
	.tile.cal {
		display: flex;
		align-items: center;
		gap: 2cqw;
		font-weight: var(--w-bold);
	}
	p,
	h3,
	h4,
	ul,
	ol {
		margin: 0;
	}
	ul,
	ol {
		padding: 0;
		list-style: none;
	}
	header {
		display: grid;
		gap: 1.2cqw;
	}
	h3 {
		font-size: var(--ps-title);
		font-weight: var(--w-heavy);
		letter-spacing: var(--track-tight);
	}
	h3.q {
		font-size: calc(var(--ps-title) * 0.82);
		line-height: var(--lh-head);
	}
	h4 {
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--ps-quiet);
	}
	.sub,
	.quiet,
	.note {
		font-size: var(--ps-small);
		color: var(--ps-quiet);
	}
	.note {
		line-height: var(--lh-snug);
	}
	.eyebrow,
	.job,
	.yes,
	.lamp,
	.name {
		display: inline-flex;
		align-items: center;
		gap: 1.6cqw;
	}
	.eyebrow {
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--n-cyan);
	}
	.rows,
	.group {
		display: grid;
		gap: 2cqw;
	}
	.tile {
		display: grid;
		gap: 1.4cqw;
		padding: 3cqw 3.4cqw;
		border-radius: 3.4cqw;
		background: var(--ps-tile);
		font-size: var(--ps-small);
	}
	.row1 {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 2cqw;
	}
	.date {
		font-size: var(--ps-text);
		font-weight: var(--w-heavy);
	}
	.job {
		font-weight: var(--w-bold);
		color: var(--n-cyan);
	}
	.yes {
		font-weight: var(--w-bold);
		color: var(--ps-ink);
	}
	.yes :global(svg) {
		padding: 0.6cqw;
		border-radius: 50%;
		background: var(--pub-accent);
		color: var(--white);
	}
	.btn {
		padding: 1.4cqw 3cqw;
		border-radius: var(--r-pill);
		background: var(--pub-accent);
		color: var(--white);
		font-weight: var(--w-bold);
	}
	.link {
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--n-cyan);
		text-decoration: underline;
		text-underline-offset: 0.6cqw;
	}
	.person,
	.order {
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 2.6cqw;
	}
	.order {
		grid-template-columns: 1fr auto;
	}
	.face {
		display: grid;
		place-items: center;
		width: 7cqw;
		height: 7cqw;
		border-radius: 50%;
		background: color-mix(in srgb, var(--n-cyan) 35%, var(--ps-bg));
		font-weight: var(--w-heavy);
	}
	.name {
		font-weight: var(--w-bold);
		font-size: var(--ps-text);
	}
	.chip {
		padding: 0.8cqw 2.2cqw;
		border-radius: var(--r-pill);
		border: 0.4cqw solid var(--ps-line);
		color: var(--ps-quiet);
		font-weight: var(--w-bold);
	}
	.order.done {
		color: var(--ps-quiet);
	}
	.order.done .name {
		font-weight: var(--w-medium);
	}
	.order.now {
		background: color-mix(in srgb, var(--pub-accent) 34%, var(--ps-bg));
		box-shadow: inset 0 0 0 0.5cqw var(--pub-accent); /* raw-ok: ring or stripe sized in the preview card's own width (cqw), no token */
	}
	.order.now .chip {
		border-color: transparent;
		background: var(--pub-accent);
		color: var(--white);
	}
	/* The live lamp: red is status, always with its word, and still (a preview never pulses). */
	.lamp {
		width: fit-content;
		padding: 0.8cqw 2.4cqw;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--live) 24%, var(--ps-bg));
		font-size: var(--ps-small);
		font-weight: var(--w-heavy);
	}
	.dot {
		width: 2cqw;
		height: 2cqw;
		border-radius: 50%;
		background: var(--live);
	}
	.numbered {
		grid-template-columns: auto 1fr;
		align-items: center;
		gap: 2.6cqw;
	}
	.n {
		display: grid;
		place-items: center;
		width: 6cqw;
		height: 6cqw;
		border-radius: 50%;
		background: color-mix(in srgb, var(--n-cyan) 30%, var(--ps-bg));
		font-weight: var(--w-heavy);
	}
	.grab {
		gap: 1cqw;
	}
	/* A drawn desk: six channel strips, one picked out with its word below the question. */
	.desk {
		grid-template-columns: repeat(6, 1fr);
		gap: 2cqw;
		padding: 4cqw 3cqw 3cqw;
	}
	.ch {
		display: grid;
		justify-items: center;
		gap: 1.6cqw;
		padding-block: 1.4cqw;
		border-radius: 2cqw;
	}
	.slot {
		position: relative;
		width: 1.2cqw;
		height: 34cqw;
		border-radius: var(--r-pill);
		background: var(--ps-line);
	}
	.cap {
		position: absolute;
		left: 50%;
		width: 7cqw;
		height: 4cqw;
		border-radius: 1cqw;
		background: color-mix(in srgb, var(--ps-ink) 70%, var(--ps-bg));
		transform: translate(-50%, 50%);
	}
	.lbl {
		font-weight: var(--w-bold);
		color: var(--ps-quiet);
	}
	.picked {
		background: color-mix(in srgb, var(--pub-accent) 30%, transparent);
		box-shadow: inset 0 0 0 0.5cqw var(--pub-accent); /* raw-ok: ring or stripe sized in the preview card's own width (cqw), no token */
	}
	.picked .cap {
		background: var(--pub-accent);
	}
	.picked .lbl {
		color: var(--ps-ink);
	}
</style>
