<script lang="ts">
	// The sound desk trainer, Check yourself mode (DESIGN.md "Sound desk trainer"): the "Find the
	// control" practice drill. A prompt names a job in plain words; the learner taps the control
	// on a cropped picture or picks it from the list (the keyboard and screen-reader path, and a
	// complete alternative). One pick a prompt, then the control is ringed with a sentence of
	// why. Six prompts a round, no clock, no streak, nothing red; a pick that was not the one
	// gets a calm line about what that control does. The round is saved to the person's own
	// practice results like every other drill (the server takes the person from the session).
	import { onMount, tick } from 'svelte';
	import Icon from '../Icon.svelte';
	import XpEarned from '../game/XpEarned.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { deskImageUrl, pickAt, ringPlace, type DeskSet } from '#lib/desk.js';
	import { DESK_AREAS, DESK_CONTROLS, controlByKey } from '#lib/content/desk-controls.js';
	import {
		answerNames,
		buildRound,
		cropFor,
		frameFor,
		frameSpots,
		isRight,
		missLine,
		scoreFinds,
		type FindPrompt
	} from '#lib/practice/find-control.js';
	import { appear } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let { set, plays = 0 }: { set: DeskSet | null; plays?: number } = $props();

	// Rounds already played pick the round, so a new visit starts on a different six. Read once:
	// saving a round must not reshuffle the one on screen.
	// svelte-ignore state_referenced_locally
	const base = plays;
	let round = $state(0);
	const prompts = $derived(buildRound((base + round) * 101 + 7));

	let at = $state(0);
	let picked = $state<string | null>(null);
	let log = $state<{ prompt: FindPrompt; picked: string }[]>([]);
	let done = $state(false);
	let nothing = $state(false);
	let saved = $state<{ xp: number } | null>(null);
	let problem = $state('');

	const q = $derived(prompts[at]);
	const answered = $derived(picked !== null);
	const right = $derived(!!q && isRight(q, picked));
	const result = $derived(scoreFinds(log.map((l) => isRight(l.prompt, l.picked))));
	const again = $derived(log.filter((l) => !isRight(l.prompt, l.picked)));

	// The picture: the prompt's frame, cropped from its view (null runs from the list alone).
	const frame = $derived(q ? frameFor(q) : null);
	let broken = $state<Record<string, boolean>>({});
	const crop = $derived(
		set && frame && set.views.includes(frame.view) && !broken[frame.view]
			? cropFor(frame, set.boxes)
			: null
	);
	const spots = $derived(set && frame && crop ? frameSpots(frame, set.boxes, crop) : []);
	const hasLight = $derived(
		!!frame && !!set?.light.includes(frame.view) && !broken[`${frame.view}-light`]
	);
	// After a pick: a ring on every right answer this frame shows, and a mark on the pick.
	const rings = $derived(
		answered && q
			? spots
					.filter((s) => q.answers.includes(s.key))
					.map((s) => ({
						key: s.key,
						name: controlByKey(s.key)?.name ?? '',
						...ringPlace(s.box, 0.012)
					}))
			: []
	);
	const pickSpot = $derived(answered && !right ? spots.find((s) => s.key === picked) : undefined);

	let well = $state<HTMLElement>();
	let said = $state<HTMLElement>();
	let promptEl = $state<HTMLElement>();
	let list = $state<HTMLElement>();

	// Where the list sits under the picture (below 1100px), it folds behind "Pick from the list"
	// so the answer, the why and Next stay on one screen. It is open whenever the picture is not
	// there, for anyone who moves with the keyboard, and whenever the person opens it.
	let stacked = $state(false);
	let keyboard = $state(false);
	let userOpen = $state<boolean | null>(null);
	const listOpen = $derived(userOpen ?? (!stacked || keyboard || !crop));
	onMount(() => {
		const mq = matchMedia('(max-width: 1099px)');
		const sync = () => (stacked = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		const key = (e: KeyboardEvent) => {
			if (e.key === 'Tab') keyboard = true;
		};
		addEventListener('keydown', key);
		return () => {
			mq.removeEventListener('change', sync);
			removeEventListener('keydown', key);
		};
	});

	async function pick(key: string) {
		if (answered || !q) return;
		picked = key;
		nothing = false;
		log = [...log, { prompt: q, picked: key }];
		playSound('tick');
		await tick();
		// The answer is the next thing to read, by eye and by screen reader.
		said?.focus({ preventScroll: true });
		said?.scrollIntoView({ block: 'nearest' });
	}

	function tap(e: MouseEvent) {
		if (answered || !well) return;
		const r = well.getBoundingClientRect();
		const key = pickAt(
			(e.clientX - r.left) / r.width,
			(e.clientY - r.top) / r.height,
			spots,
			44 / r.width,
			44 / r.height
		);
		if (key) void pick(key);
		else nothing = true;
	}

	async function next() {
		if (at + 1 >= prompts.length) return finish();
		at += 1;
		picked = null;
		nothing = false;
		await tick();
		promptEl?.focus({ preventScroll: true });
		promptEl?.scrollIntoView({ block: 'nearest' });
	}

	async function finish() {
		done = true;
		problem = '';
		playSound('confirm');
		try {
			const r = await fetch('/my/learn/practice/result', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ drill: 'find-the-control', score: result.score })
			});
			if (!r.ok) throw new Error(String(r.status));
			saved = await r.json();
		} catch {
			problem = 'This round was not saved. Check the connection and have another go.';
		}
	}

	function goAgain() {
		round += 1;
		at = 0;
		picked = null;
		log = [];
		saved = null;
		done = false;
	}

	// The list: arrow keys, Home and End move the focus through the controls (Enter picks).
	function keys(e: KeyboardEvent) {
		const btns = [...(list?.querySelectorAll<HTMLButtonElement>('button[data-key]') ?? [])];
		const i = btns.indexOf(document.activeElement as HTMLButtonElement);
		if (i < 0) return;
		const moves: Record<string, number> = {
			ArrowDown: i + 1,
			ArrowRight: i + 1,
			ArrowUp: i - 1,
			ArrowLeft: i - 1,
			Home: 0,
			End: btns.length - 1
		};
		const to = moves[e.key];
		if (to === undefined) return;
		e.preventDefault();
		btns[(to + btns.length) % btns.length]?.focus();
	}
</script>

{#if done}
	<section class="end" in:appear aria-labelledby="check-end-head">
		<p class="readout">Round finished</p>
		<h2 id="check-end-head">
			<Icon name={result.clean ? 'medal' : 'target'} size={22} />
			{result.first} of {result.of} found first time
		</h2>
		{#if result.clean}
			<p>Every one found first time. That is a clean run.</p>
		{:else}
			<p>Worth another look, whenever you like:</p>
			<ul class="again">
				{#each again as l (l.prompt.id)}
					{@const key = l.prompt.answers[0]}
					<li>
						<a href="/my/learn/desk?c={encodeURIComponent(key)}">
							<Icon name="search" size={16} />
							<span>
								<strong>{answerNames(l.prompt)}</strong>
								<small>{l.prompt.situation}</small>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#if saved}<XpEarned points={saved.xp} />{/if}
		{#if problem}<p class="note" role="alert">{problem}</p>{/if}
		<div class="row">
			<Button onclick={goAgain} icon="resume">Go again</Button>
			<Button href="/my/learn/practice" variant="secondary">All drills</Button>
		</div>
	</section>
{:else if q}
	<div class="check">
		<section class="prompt" aria-labelledby="check-prompt">
			<p class="readout">{at + 1} of {prompts.length}</p>
			<h2 id="check-prompt" tabindex="-1" bind:this={promptEl}>{q.situation}</h2>
			<p class="ask">Which control do you reach for?</p>
		</section>

		<section class="stage" aria-label="The desk">
			{#if crop && set && frame}
				<figure class="pic" style:--a={crop.aspect}>
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
					<!-- The list of controls is the keyboard path; a tap here is a shortcut for pointers. -->
					<div class="well" class:open={!answered} bind:this={well} onclick={tap}>
						{#key frame.id}
							<div
								class="layer"
								style:width="{100 / crop.w}%"
								style:height="{100 / crop.h}%"
								style:left="{(-crop.x / crop.w) * 100}%"
								style:top="{(-crop.y / crop.h) * 100}%"
							>
								<img
									class="studio"
									class:paired={hasLight}
									src={deskImageUrl(set.version, frame.view)}
									alt={frame.alt}
									width="1600"
									height="1067"
									decoding="async"
									onerror={() => (broken = { ...broken, [frame.view]: true })}
								/>
								{#if hasLight}
									<img
										class="lightpic"
										src={deskImageUrl(set.version, frame.view, 'light')}
										alt={frame.alt}
										width="1600"
										height="1067"
										decoding="async"
										onerror={() => (broken = { ...broken, [`${frame.view}-light`]: true })}
									/>
								{/if}
							</div>
						{/key}
						{#each spots as s (s.key)}
							<span
								class="dot"
								aria-hidden="true"
								style:left="{(s.box.x + s.box.w / 2) * 100}%"
								style:top="{(s.box.y + s.box.h / 2) * 100}%"
							></span>
						{/each}
						{#if pickSpot}
							<span
								class="yours"
								aria-hidden="true"
								style:left="{(pickSpot.box.x + pickSpot.box.w / 2) * 100}%"
								style:top="{(pickSpot.box.y + pickSpot.box.h / 2) * 100}%"
							></span>
						{/if}
						{#each rings as r (r.key)}
							<span
								class="ring"
								aria-hidden="true"
								style:left="{r.cx}%"
								style:top="{r.cy}%"
								style:width="max(1.75rem, {r.w}%)"
								style:height="max(1.75rem, {r.h}%)"
							></span>
							<span
								class="tag"
								class:below={r.cy - r.h / 2 < 16}
								aria-hidden="true"
								style:left="{Math.min(80, Math.max(20, r.cx))}%"
								style:top="{r.cy - r.h / 2 < 16 ? r.cy + r.h / 2 : r.cy - r.h / 2}%"
							>
								{r.name}
							</span>
						{/each}
					</div>
					<figcaption class="visually-hidden">
						{answered
							? `${answerNames(q)} is ringed in this picture.`
							: 'Each dot marks a control you can tap. The list of controls below does the same job.'}
					</figcaption>
				</figure>
				<p class="tip" role="status">
					{#if nothing && !answered}
						<Icon name="info" size={16} />No control just there. Tap a dot, or pick from the list.
					{:else if !answered}
						<Icon name="target" size={16} />Tap a dot on the picture, or pick from the list.
					{/if}
				</p>
			{:else}
				<p class="tip">
					<Icon name="info" size={16} />The pictures of the desk are not here just now, so pick from
					the list of controls.
				</p>
			{/if}
		</section>

		<section class="list" aria-labelledby="check-list-head">
			<h2 id="check-list-head" class="list-head">Controls</h2>
			{#if stacked}
				<button
					type="button"
					class="fold"
					aria-expanded={listOpen}
					aria-controls="check-groups"
					onclick={() => (userOpen = !listOpen)}
				>
					<span class="chev" class:open={listOpen}><Icon name="chevron" size={18} /></span>
					Pick from the list
				</button>
			{/if}
			<p class="fine" hidden={!listOpen}>
				Every control is here. Arrow keys move through the list.
			</p>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="groups" id="check-groups" hidden={!listOpen} bind:this={list} onkeydown={keys}>
				{#each DESK_AREAS as a (a.id)}
					<div class="group" role="group" aria-labelledby="check-area-{a.id}">
						<h3 id="check-area-{a.id}">{a.label}</h3>
						<ul>
							{#each DESK_CONTROLS as d (d.key)}
								{#if d.area === a.id}
									{@const shown = answered && q.answers.includes(d.key)}
									{@const mine = answered && !right && picked === d.key}
									<li>
										<button
											type="button"
											data-key={d.key}
											class:shown
											class:mine
											disabled={answered}
											onclick={() => pick(d.key)}
										>
											<span class="name">{d.name}</span>
											{#if shown}
												<span class="mark"><Icon name="check" size={14} />This one</span>
											{:else if mine}
												<span class="mark">Your pick</span>
											{/if}
										</button>
									</li>
								{/if}
							{/each}
						</ul>
					</div>
				{/each}
			</div>
		</section>

		<section class="said" class:waiting={!answered} aria-labelledby="check-said">
			{#if answered}
				<div in:appear>
					<h2 id="check-said" tabindex="-1" bind:this={said}>
						<Icon name={right ? 'check' : 'info'} size={20} />
						{right ? 'Found it' : `It is ${answerNames(q)}`}
					</h2>
					{#if !right && picked}<p>{missLine(q, picked)}</p>{/if}
					<p><strong>Why:</strong> {q.why}</p>
					<div class="row">
						<Button iconEnd="arrow-right" onclick={next}>
							{at + 1 >= prompts.length ? 'See how it went' : 'Next one'}
						</Button>
					</div>
				</div>
			{:else}
				<h2 id="check-said" class="quiet">One pick each, no clock.</h2>
				<p class="fine">After you pick, the control is ringed and you see why.</p>
			{/if}
		</section>
	</div>
{/if}

<style>
	.check {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--well-bg: #24272c;
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		grid-template-areas: 'prompt' 'stage' 'said' 'list';
	}
	.prompt {
		grid-area: prompt;
	}
	.stage {
		grid-area: stage;
		display: grid;
		gap: var(--s-2);
		justify-items: center;
		min-width: 0;
	}
	.list {
		grid-area: list;
	}
	.said {
		grid-area: said;
	}
	@media (min-width: 1024px) {
		.check {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
			grid-template-areas: 'prompt list' 'stage list' 'said list';
			grid-template-rows: auto auto minmax(0, 1fr);
		}
		.list {
			display: flex;
			flex-direction: column;
			min-height: 0;
		}
		.list .groups {
			flex: 1 1 0;
			min-height: 12rem;
			overflow-y: auto;
			overscroll-behavior: contain;
		}
	}
	/* Wide screens: the picture on the left at the window's height, the prompt and the answer
	   beside it, so the ring and Next are both in view without a scroll. */
	@media (min-width: 1280px) {
		.check {
			grid-template-columns: minmax(0, 1fr) minmax(16rem, 21rem) minmax(18rem, 22rem);
			grid-template-areas: 'stage prompt list' 'stage said list';
			grid-template-rows: auto minmax(0, 1fr);
		}
		.stage {
			align-self: start;
		}
		.said {
			align-self: start;
		}
		.pic {
			width: min(100%, calc(max(26rem, min(36rem, 100svh - 22rem)) * var(--a)));
		}
	}

	.prompt,
	.said,
	.list,
	.end {
		min-width: 0;
		padding: var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--elev-raised);
	}
	.readout {
		margin: 0 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
		line-height: var(--lh-head);
	}
	h2:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 4px;
		border-radius: var(--r-sm);
	}
	.prompt h2 {
		font-size: var(--t-xl);
		text-wrap: pretty;
	}
	.ask {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
	}

	/* The picture: one view cropped to a family of controls, in the trainer's dark well. */
	.pic {
		--desk-dim: rgb(10 14 22 / 0.32);
		position: relative;
		margin: 0;
		min-width: 0;
		width: min(100%, calc(min(36rem, 78svh) * var(--a)));
	}
	.well {
		position: relative;
		aspect-ratio: var(--a);
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--well-bg);
		box-shadow: var(--elev-raised);
		touch-action: manipulation;
	}
	.well.open {
		cursor: pointer;
	}
	.layer {
		position: absolute;
	}
	.layer img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		user-select: none;
		-webkit-user-drag: none;
	}
	/* A new frame fades in over the dark well; nothing moves under reduced motion. */
	@media (prefers-reduced-motion: no-preference) {
		.layer {
			animation: check-in var(--dur-swap) var(--ease-out);
		}
	}
	@keyframes check-in {
		from {
			opacity: 0;
		}
	}
	/* Light theme shows the light-backdrop twin where there is one (the shared theme switch). */
	.studio.paired {
		display: none;
	}
	:global(:root[data-theme='dark']) .studio.paired {
		display: block;
	}
	:global(:root[data-theme='dark']) .pic {
		--desk-dim: rgb(10 14 22 / 0.5);
	}
	:global(:root[data-theme='dark']) .lightpic {
		display: none;
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .studio.paired {
			display: block;
		}
		:global(:root:not([data-theme='light'])) .pic {
			--desk-dim: rgb(10 14 22 / 0.5);
		}
		:global(:root:not([data-theme='light'])) .lightpic {
			display: none;
		}
	}
	.dot {
		position: absolute;
		width: 12px;
		height: 12px;
		margin: calc(var(--s-1h) * -1) 0 0 calc(var(--s-1h) * -1);
		border-radius: 50%;
		background: var(--white);
		--own-shadow: 0 0 0 2px rgb(20 24 31 / 0.75);
		box-shadow: var(--own-shadow);
		opacity: 0.85;
		pointer-events: none;
	}
	.yours {
		position: absolute;
		width: 2rem;
		height: 2rem;
		margin: -1rem 0 0 -1rem; /* raw-ok: centres the 2rem marker on the tap point */
		border: 2px dashed var(--white);
		border-radius: 50%;
		--own-shadow: 0 0 0 1px rgb(20 24 31 / 0.6);
		box-shadow: var(--own-shadow);
		pointer-events: none;
	}
	.ring {
		position: absolute;
		transform: translate(-50%, -50%);
		border-radius: var(--r-sm);
		--own-shadow: 0 0 0 2px var(--white), 0 0 0 5px var(--acc), 0 0 0 100vmax var(--desk-dim);
		box-shadow: var(--own-shadow);
		pointer-events: none;
	}
	/* Two right answers on one frame: only the first ring dims the rest. */
	.ring ~ .ring {
		--own-shadow: 0 0 0 2px var(--white), 0 0 0 5px var(--acc);
		box-shadow: var(--own-shadow);
	}
	.tag {
		position: absolute;
		transform: translate(-50%, calc(-100% - 10px));
		max-width: 70%;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--btnink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		pointer-events: none;
	}
	.tag.below {
		transform: translate(-50%, 10px);
	}
	.tip {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 1.5rem;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}

	/* The answer: what it was, the calm line, why, Next. */
	.said h2 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.said h2.quiet {
		font-size: var(--t-md);
	}
	.said p {
		margin: var(--s-2) 0 0;
		line-height: var(--lh-body);
	}
	.said.waiting {
		box-shadow: none;
		background: var(--sf2);
	}
	.fine {
		margin: var(--s-h) 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin-top: var(--s-3);
	}

	/* "Pick from the list": the fold where the list sits under the picture. */
	.fold {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--control, 44px);
		padding: 0 var(--s-4);
		border: 1px solid var(--ln2, var(--ln));
		border-radius: var(--r-pill);
		background: var(--card);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.chev {
		display: inline-flex;
		transform: rotate(90deg);
		transition: transform var(--dur-1, 0.15s) var(--ease-out, ease-out);
	}
	.chev.open {
		transform: rotate(-90deg);
	}
	.fold:focus-visible {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 2px;
	}
	/* The list: real buttons, grouped by where they are on the desk. */
	.list-head {
		font-size: var(--t-lg);
	}
	.groups {
		display: grid;
		gap: var(--s-3);
	}
	.list {
		container-type: inline-size;
	}
	@container (min-width: 36rem) {
		.groups {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.groups {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	h3 {
		margin: 0 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--row-list);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	li button:hover:not(:disabled) {
		background: var(--sf2);
	}
	li button:disabled {
		cursor: default;
		color: var(--ink2);
	}
	li button.shown {
		background: var(--accbg);
		box-shadow: inset 3px 0 0 var(--acc);
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	li button.mine {
		box-shadow: var(--ring-firm);
		color: var(--ink);
	}
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		flex: none;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}

	/* The end of a round: a count, what is worth another look, Go again. */
	.end {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
		max-width: 44rem;
	}
	.end h2 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-xl);
	}
	.end p {
		margin: 0;
		color: var(--ink2);
	}
	.again {
		width: 100%;
	}
	.again a {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
	}
	.again a:hover {
		background: var(--sf2);
	}
	.again a > :global(svg) {
		flex: none;
		margin-top: var(--s-1);
		color: var(--acc);
	}
	.again span {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.again strong {
		color: var(--acc);
	}
	.again small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		color: var(--ink);
	}
</style>
