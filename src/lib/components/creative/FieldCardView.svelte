<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// The field card view (DESIGN.md "Field cards"), drawn by /my/shoots/card/[job]: the recipe card for someone holding a camera for
	// the first time. Three glance panels (settings drawn as instrument readouts, the every-shot
	// steps with big numerals, and the "if this, do that" fix list), then folds for the shot
	// list, habits, room rules and the before and after ticks. Words come from the published
	// card over the built-in one (`readyCard`); camera words are already filled in.
	// Ticks are kept only for a shoot the person has claimed (`?shoot=`); elsewhere they are a
	// plain list for the moment. Prints as a pocket card (the glance panels only).
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import InlineText from '#lib/components/blocks/InlineText.svelte';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import IconTile from '#lib/components/ui/IconTile.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import StatusChip from '#lib/components/ui/StatusChip.svelte';
	import { expand, rise } from '#lib/motion.js';
	import SituationCards from './SituationCards.svelte';
	import { spotsListHref } from '#lib/shot-spots.js';
	import type { SituationKey } from '#lib/shot-list.js';
	import {
		fieldCardPath,
		type FieldCardJob,
		type LineSection,
		type ReadyCard
	} from '#lib/field-cards.js';

	let {
		data,
		form
	}: {
		data: {
			title: string;
			openFirst?: readonly SituationKey[];
			card: ReadyCard;
			shoot: { id: string; title: string; date: string } | null;
			ticks: string[];
			canEdit: boolean;
		};
		form?: { message?: string } | null;
	} = $props();

	const card = $derived(data.card);
	const job = $derived(card.job as FieldCardJob);
	const other = $derived<FieldCardJob>(job === 'photo' ? 'video' : 'photo');
	const jobWord = $derived(jobName(job));

	const SECTION_SEM: Record<LineSection, string> = {
		shots: 'card-shots',
		habits: 'card-habits',
		rules: 'card-rules',
		before: 'card-before',
		after: 'card-after'
	};

	// Ticks: what the server holds, changed at once on a tap (and put back if the save fails).
	let ticked = $state(new Set<string>());
	$effect.pre(() => {
		ticked = new Set(data.ticks);
	});
	let tickProblem = $state('');

	// Folds: the first checklist starts open (it is the phone's main job), the rest start shut.
	let open = $state<Record<string, boolean>>({});
	$effect.pre(() => {
		open = { before: true, after: false };
	});
	// The first checklist sits under the settings (a phone meets it before the fix list); the
	// other folds follow the fix list in the second column.
	const firstTicks = $derived(card.sections.find((s) => s.ticks) ?? null);
	const restFolds = $derived(card.sections.filter((s) => s !== firstTicks));
	const toggle = (key: string) => (open = { ...open, [key]: !open[key] });

	function flip(id: string, on: boolean) {
		const next = new Set(ticked);
		if (on) next.add(id);
		else next.delete(id);
		ticked = next;
	}

	const pad = (n: number) => String(n).padStart(2, '0');
	const doneIn = (ids: { id: string }[]) => ids.filter((l) => ticked.has(l.id)).length;
	const shootDate = $derived(
		data.shoot
			? new Date(`${data.shoot.date}T12:00:00`).toLocaleDateString('en-US', {
					weekday: 'short',
					month: 'short',
					day: 'numeric'
				})
			: ''
	);
	const editHref = $derived(`/admin/content/field-cards?job=${job}`);
</script>

{#snippet fold(sec: ReadyCard['sections'][number])}
	{@const isOpen = !!open[sec.key]}
	<section class="fold screen-only" class:open={isOpen}>
		<h2 class="fold-h">
			<button
				type="button"
				class="fold-btn"
				aria-expanded={isOpen}
				aria-controls={`fc-${sec.key}`}
				onclick={() => toggle(sec.key)}
			>
				<IconTile sem={SECTION_SEM[sec.key]} hue={job} size="sm" plain />
				<span class="fold-title">{sec.title}</span>
				{#if sec.ticks}
					<span class="fold-count readout">{doneIn(sec.lines)} of {sec.lines.length}</span>
				{:else}
					<span class="fold-count readout">{sec.lines.length}</span>
				{/if}
				<span class="chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
			</button>
		</h2>
		{#if isOpen}
			<div class="fold-body" id={`fc-${sec.key}`} transition:expand>
				{#if sec.ticks}
					{#if !data.shoot}
						<p class="quiet">
							Ticks here are not kept. Open this card from your shoot to keep them.
						</p>
					{/if}
					<ul class="ticks" role="list">
						{#each sec.lines as l (l.id)}
							{@const on = ticked.has(l.id)}
							<li>
								{#if data.shoot}
									<form
										method="POST"
										action="?/tick"
										use:enhance={() => {
											tickProblem = '';
											flip(l.id, !on);
											return async ({ result }) => {
												if (result.type !== 'success') {
													flip(l.id, on);
													tickProblem =
														result.type === 'failure'
															? String(result.data?.message ?? '')
															: 'That did not save. Try again.';
												}
											};
										}}
									>
										<input type="hidden" name="shoot" value={data.shoot.id} />
										<input type="hidden" name="item" value={l.id} />
										<input type="hidden" name="on" value={on ? '0' : '1'} />
										<button type="submit" class="tick" role="checkbox" aria-checked={on}>
											<span class="box" aria-hidden="true">
												{#if on}<Icon name="check" size={16} />{/if}
											</span>
											<span class="tick-text"><InlineText text={l.text} /></span>
										</button>
									</form>
								{:else}
									<button
										type="button"
										class="tick"
										role="checkbox"
										aria-checked={on}
										onclick={() => flip(l.id, !on)}
									>
										<span class="box" aria-hidden="true">
											{#if on}<Icon name="check" size={16} />{/if}
										</span>
										<span class="tick-text"><InlineText text={l.text} /></span>
									</button>
								{/if}
							</li>
						{/each}
					</ul>
					{#if tickProblem || form?.message}
						<p class="problem" role="alert">{tickProblem || form?.message}</p>
					{/if}
				{:else}
					<ul class="lines" class:numbered={sec.key === 'shots'} role="list">
						{#each sec.lines as l, i (l.id)}
							<li>
								{#if sec.key === 'shots'}
									<span class="lnum readout" aria-hidden="true">{i + 1}</span>
								{:else}
									<span class="dot" aria-hidden="true"></span>
								{/if}
								<p><InlineText text={l.text} /></p>
							</li>
						{/each}
					</ul>
					{#if sec.key === 'rules'}
						<a class="spots-link" href={spotsListHref}>
							<Icon name="pin" size={16} />
							See where to stand on the shot spots map
							<Icon name="arrow-right" size={16} />
						</a>
					{/if}
				{/if}
			</div>
		{/if}
	</section>
{/snippet}

<div class="page-wrap fc" data-job={job}>
	<PageHeader
		title={data.title}
		back={{ href: '/my/shoots', label: 'Shoots' }}
		sem={`job-${job}`}
		status={card.cameraLabel}
		menu={[
			{
				label: `Open the ${jobName(other)} card`,
				href: fieldCardPath(other),
				icon: other === 'photo' ? 'camera' : 'video'
			},
			{ label: 'Print a pocket card', onselect: () => window.print(), icon: 'print' },
			...(data.canEdit ? [{ label: 'Edit this card', href: editHref, icon: 'edit' as const }] : [])
		]}
	/>

	<div class="lead" data-tour="fieldcard-lead">
		<p class="intro"><InlineText text={card.intro} /></p>
		<div class="chips">
			{#if !card.checked}
				<StatusChip
					state="state-being-checked"
					detail="A leader is trying these numbers in the room"
				/>
			{/if}
			{#if data.shoot}
				<span class="for">
					<Icon name={job === 'photo' ? 'camera' : 'video'} size={16} />
					For {data.shoot.title}, {shootDate}
				</span>
			{/if}
		</div>
	</div>

	<div class="cols">
		<div class="col">
			<section class="panel setup" aria-labelledby="fc-setup" data-tour="fieldcard-setup">
				<header class="ph">
					<IconTile sem="card-setup" hue={job} size="sm" plain />
					<h2 id="fc-setup">Set it once</h2>
					<span class="ph-note">Before the service</span>
				</header>
				<ul class="dials" role="list">
					{#each card.settings as s, i (s.id)}
						<li class="dial" in:rise={{ delay: i * 40 }}>
							<span class="k">{s.set}</span>
							<span class="v readout" class:long={s.to.length > 7}>{s.to}</span>
							{#if s.note}<span class="n">{s.note}</span>{/if}
						</li>
					{/each}
				</ul>
			</section>

			<section class="panel shot" aria-labelledby="fc-shot">
				<header class="ph">
					<IconTile sem="card-shot" hue={job} size="sm" plain />
					<h2 id="fc-shot">Every shot</h2>
				</header>
				<ol class="steps" role="list">
					{#each card.steps as s, i (s.id)}
						<li class="step">
							<span class="num readout" aria-hidden="true">{pad(i + 1)}</span>
							<p><InlineText text={s.text} /></p>
						</li>
					{/each}
				</ol>
			</section>

			{#if firstTicks}{@render fold(firstTicks)}{/if}
		</div>
		<div class="col">
			<section class="panel fix" aria-labelledby="fc-fix" data-tour="fieldcard-fix">
				<header class="ph">
					<IconTile sem="card-fix" hue={job} size="sm" plain />
					<h2 id="fc-fix">Fix it</h2>
					<span class="ph-note">If the {job === 'photo' ? 'picture' : 'video'} is...</span>
				</header>
				<ul class="fixes" role="list">
					{#each card.fixes as x (x.id)}
						<li class="fixrow">
							<p class="when">{x.when}</p>
							<span class="arrow" aria-hidden="true"><Icon name="arrow-right" size={16} /></span>
							<p class="do"><span class="sr">Do this: </span><InlineText text={x.fix} /></p>
						</li>
					{/each}
				</ul>
			</section>
			{#each restFolds as sec (sec.key)}{@render fold(sec)}{/each}
		</div>
	</div>

	<SituationCards situations={card.situations} focus={data.openFirst ?? []} {job} />

	<footer class="foot screen-only">
		<Button variant="secondary" icon="print" onclick={() => window.print()}>
			Print a pocket card
		</Button>
		<Button
			variant="quiet"
			href={fieldCardPath(other)}
			icon={other === 'photo' ? 'camera' : 'video'}
		>
			{jobName(other)} card
		</Button>
		<span class="grow"></span>
		<p class="quiet">Something here does not match the camera? Tell a leader.</p>
		{#if data.canEdit}<EditThis href={editHref} label={`Edit the ${jobWord} card`} />{/if}
	</footer>
</div>

<style>
	.fc {
		--fc: var(--photo);
		--fc-solid: var(--photosolid);
		--fc-bg: var(--photobg);
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.fc[data-job='video'] {
		--fc: var(--video);
		--fc-solid: var(--videosolid);
		--fc-bg: var(--videobg);
	}

	/* ---------- the lead line ---------- */
	.lead {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
	}
	.intro {
		margin: 0;
		flex: 1 1 auto;
		font-size: var(--t-md);
		line-height: var(--lh-snug);
		color: var(--ink);
		max-width: var(--measure-wide);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.for {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--chip-status);
		padding: var(--s-1) var(--s-2h);
		border-radius: var(--r-sm);
		background: var(--fc-bg);
		color: var(--fc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}

	/* ---------- the glance panels ---------- */
	/* Two stacks from 1024px: settings, every shot and the first checklist; the fix list and the
	   rest. Each column packs by itself, so an open fold never leaves a hole beside it. A phone
	   reads them in the same order, one under the other. */
	.cols {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.cols {
			grid-template-columns: minmax(0, 7fr) minmax(0, 6fr);
		}
	}
	.panel {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--card-pad);
		background: var(--sf);
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-xl);
		box-shadow: var(--e-1);
		overflow: hidden;
	}
	.panel::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: var(--s-h);
		background: var(--fc-solid);
	}
	.ph {
		display: flex;
		align-items: center;
		gap: var(--s-2h);
	}
	.ph h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
		color: var(--ink);
	}
	.ph-note {
		margin-left: auto;
		font-size: var(--t-sm);
		color: var(--ink2);
	}

	/* Settings as instrument readouts: label, the value large, a note. */
	.dials {
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	@media (min-width: 640px) {
		.dials {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.dial {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding: var(--s-2h) var(--s-3);
		background: var(--well);
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-lg);
		box-shadow: var(--well-shadow);
	}
	.dial::after {
		content: '';
		position: absolute;
		top: var(--s-2h);
		right: var(--s-2h);
		width: var(--s-1h);
		height: var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--fc-solid);
	}
	.k {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.v {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		color: var(--ink);
		overflow-wrap: normal;
		hyphens: none;
	}
	/* A long value ("Continuous", "Face tracking") steps down a size rather than break a word. */
	.v.long {
		font-size: var(--t-lg);
	}
	.n {
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		color: var(--ink2);
	}

	/* Every shot: big numerals in the job's colour. */
	.steps {
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.step {
		display: grid;
		grid-template-columns: var(--s-10) minmax(0, 1fr);
		align-items: baseline;
		gap: var(--s-2);
		padding: var(--s-2h) 0;
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.step:first-child {
		border-top: 0;
		padding-top: 0;
	}
	.num {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		color: var(--fc);
	}
	.step p {
		margin: 0;
		font-size: var(--t-md);
		line-height: var(--lh-snug);
		color: var(--ink);
	}

	/* Fix it: the symptom, an arrow, what to do. Stacks on a phone. */
	.fixes {
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.fixrow {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-1);
		padding: var(--s-2h) 0;
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.fixrow:first-child {
		border-top: 0;
		padding-top: 0;
	}
	.when {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.arrow {
		display: none;
		color: var(--fc);
	}
	.do {
		margin: 0;
		font-size: var(--t-base);
		line-height: var(--lh-snug);
		color: var(--ink);
	}
	.do :global(strong),
	.step :global(strong) {
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	@media (min-width: 480px) {
		.fixrow {
			grid-template-columns: minmax(0, 2fr) auto minmax(0, 3fr);
			align-items: baseline;
			gap: var(--s-3);
		}
		.when {
			font-size: var(--t-base);
		}
		.arrow {
			display: inline-flex;
			align-self: center;
		}
	}
	.sr {
		position: absolute;
		width: var(--ring-w-1);
		height: var(--ring-w-1);
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* ---------- the folds ---------- */
	.fold {
		background: var(--sf);
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-xl);
		overflow: hidden;
		transition: border-color var(--dur-2) var(--ease-out);
	}
	.fold.open {
		border-color: var(--ln2);
	}
	.fold-h {
		margin: 0;
		font-size: inherit;
	}
	.fold-btn {
		display: flex;
		align-items: center;
		gap: var(--s-2h);
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		background: none;
		border: 0;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.fold-btn:hover {
		background: var(--hi);
	}
	.fold-btn:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--ring-w-2) * -1);
	}
	.fold-title {
		flex: 1 1 auto;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.fold-count {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.chev {
		display: inline-flex;
		color: var(--ink2);
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.fold.open .chev {
		transform: rotate(-90deg);
	}
	.fold-body {
		padding: 0 var(--s-3) var(--s-3);
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.lines,
	.ticks {
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.lines li {
		display: grid;
		grid-template-columns: var(--s-6) minmax(0, 1fr);
		align-items: baseline;
		gap: var(--s-1h);
		padding: var(--s-2) 0;
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.lines li:first-child {
		border-top: 0;
	}
	.lines p {
		margin: 0;
		line-height: var(--lh-body);
	}
	.lnum {
		font-weight: var(--w-bold);
		color: var(--fc);
	}
	.dot {
		justify-self: center;
		width: var(--s-1h);
		height: var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--fc-solid);
		transform: translateY(calc(var(--s-1h) * -1));
	}
	.tick {
		display: flex;
		align-items: center;
		gap: var(--s-2h);
		width: 100%;
		min-height: var(--row-phone);
		padding: var(--s-1) 0;
		background: none;
		border: 0;
		border-top: var(--ring-w-1) solid var(--ln);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.ticks li:first-child .tick {
		border-top: 0;
	}
	.tick:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
		border-radius: var(--r-sm);
	}
	.box {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--s-6);
		height: var(--s-6);
		border: var(--ring-w-2) solid var(--ln2);
		border-radius: var(--r-sm);
		color: var(--white);
		transition:
			background var(--dur-1) var(--ease-out),
			border-color var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.tick:active .box {
		transform: scale(var(--press));
	}
	.tick[aria-checked='true'] .box {
		background: var(--fc-solid);
		border-color: var(--fc-solid);
	}
	.tick[aria-checked='true'] .tick-text {
		color: var(--ink2);
	}
	.quiet {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.spots-link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--btn-h);
		margin-top: var(--s-2);
		color: var(--acc);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	.spots-link:hover {
		text-decoration: underline;
	}
	.problem {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink);
	}

	/* ---------- foot ---------- */
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding-top: var(--s-2);
	}
	.grow {
		flex: 1 1 auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.chev,
		.box,
		.fold {
			transition: none;
		}
	}

	/* ---------- the pocket card ---------- */
	@media print {
		.fc {
			gap: var(--s-2);
		}
		.lead .chips {
			display: none;
		}
		.cols {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--s-2);
		}
		.col {
			gap: var(--s-2);
		}
		.panel,
		.dial {
			box-shadow: none;
			break-inside: avoid;
		}
	}
</style>
