<script lang="ts">
	// The "Try a Sunday" sign-up form: name, email or phone, which job. It posts to the
	// /try page's action from any public page and works without JavaScript. The hidden
	// "website" field is a trap for bots; people never see or reach it. With scripts the post
	// goes through busyEnhance: the button spins and a second tap is dropped. The Turnstile check
	// (docs/REFERENCE.md "Bot check (Turnstile)") rides inside it; with scripts off the server refuses the
	// post calmly while the check is on. In the Try sheet on a phone (`dock`) the Send button
	// is drawn by the sheet's footer instead (`form="<idPrefix>-form"`), so it never scrolls away;
	// `onbusy` keeps that button's spinner in step.
	import Icon from '#lib/components/Icon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Field from '#lib/components/ui/Field.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import Turnstile from './Turnstile.svelte';
	import { jobInUse } from '#lib/catalog.js';
	import { CHECK_STUCK, waitForCheck } from './turnstile-script.js';
	import type { ActionResult } from '$app/forms';
	import { jobIcon } from '#lib/content/jobs.js';
	import type { JobKey } from '#lib/content/hub.js';
	import { sundayWords, TRY_JOB_NAMES } from '#lib/components/site/helpers.js';
	import { page } from '$app/state';
	import { BAND_JOBS, BAND_JOB_HINTS, type BandJob } from '#lib/band-jobs.js';
	import {
		PUBLIC_TEAMS,
		TEAM_INFO,
		teamOfJob,
		type FormTeam,
		type PublicTeam
	} from '#lib/content/teams.js';
	import { expand } from '#lib/motion.js';
	import { onMount } from 'svelte';

	type Choice = 'any' | JobKey | BandJob;

	let {
		values = {},
		errors = {},
		problem = null,
		job = 'any',
		team = 'all',
		idPrefix = 'try',
		layout = 'card',
		sunday = null,
		eagerCheck = false,
		dock = false,
		onbusy,
		onresult
	}: {
		values?: { name?: string; contact?: string; jobs?: string[]; question?: string };
		errors?: { name?: string; contact?: string; job?: string; question?: string };
		problem?: string | null;
		/** The job to tick first (from a link like /try?job=sound); more can be ticked. */
		job?: Choice;
		/** The team this page recruits for (its jobs come first), or 'all' (a team step first). */
		team?: FormTeam;
		/** Unique per page when two forms could share one. */
		idPrefix?: string;
		/** card: the white form card (home, /try, the dialog). closing: two numbered steps on the dark closing band. */
		layout?: 'card' | 'closing';
		/** The Sunday picked on a shadow-a-Sunday tile (yyyy-mm-dd); null = any Sunday. */
		sunday?: string | null;
		/** The /try page: start the bot check on load, not on the first focus. */
		eagerCheck?: boolean;
		/** The caller draws the Send button itself (the sheet's docked footer): none is drawn here. */
		dock?: boolean;
		/** Told while the post or the bot check is running, for a Send button drawn elsewhere. */
		onbusy?: (on: boolean) => void;
		/** In a dialog: the caller draws the answer itself (no navigation) and hears every result,
		 *  with what was asked for (the job keys, comma separated, and the picked Sunday; never the
		 *  name or contact). */
		onresult?: (result: ActionResult, asked: { job: string; sunday: string | null }) => void;
	} = $props();

	type Opt = { key: Choice; name: string; hint: string };
	const HINTS: Record<'any' | JobKey, string> = {
		any: 'Come and see what suits you',
		sound: 'What everyone hears',
		pp: 'The words on the screens',
		stream: 'The service, sent home',
		cam: 'What people at home see',
		photo: 'Services and events, for socials and print',
		video: 'Filming and cutting short clips'
	};
	const optOf = (k: Choice): Opt => ({
		key: k,
		name: TRY_JOB_NAMES[k],
		hint: isBand(k) ? BAND_JOB_HINTS[k as BandJob] : HINTS[k as 'any' | JobKey]
	});
	const isBand = (k: string) => (BAND_JOBS as readonly string[]).includes(k);
	const anyOpt = optOf('any');
	const iconFor = (k: Choice) =>
		k === 'any' ? 'heart' : isBand(k) ? 'music' : jobIcon[k as JobKey];
	/** A chip's icon colour: its job's own token, Worship's for the band, the accent for "Not sure". */
	const toneOf = (k: Choice) =>
		k === 'any' ? 'var(--acc)' : isBand(k) ? 'var(--worship)' : `var(--${k})`;

	// svelte-ignore state_referenced_locally
	let name = $state(values.name ?? '');
	// svelte-ignore state_referenced_locally
	let contact = $state(values.contact ?? '');
	// svelte-ignore state_referenced_locally
	let picked = $state<string[]>(values.jobs?.length ? values.jobs : [job]);

	// Teams (Nathan, 2026-12-09): a team page offers its own team's jobs, and the other two only
	// behind "Also interested in another team?"; home and /try ask which team first. Band and choir
	// are always offered (never behind `bandRota`). Without scripts every team's jobs show.
	let ready = $state(false);
	onMount(() => (ready = true));
	// svelte-ignore state_referenced_locally
	let open = $state<PublicTeam[]>(
		PUBLIC_TEAMS.filter((t) => t === team || picked.some((j) => teamOfJob(j) === t))
	);
	/** The teams whose jobs are on screen, the page's own team first. */
	// The page's own team first; without script every team shows, so the form still works.
	const order = $derived(
		team === 'all' ? PUBLIC_TEAMS : [team, ...PUBLIC_TEAMS.filter((t) => t !== team)]
	);
	const opened = (t: PublicTeam) => t === team || open.includes(t);
	const shown = $derived(!ready ? order : order.filter(opened));
	/** The team buttons: all three on home and /try, the other two on a team page. */
	const toggles = $derived(PUBLIC_TEAMS.filter((t) => t !== team));
	function toggleTeam(t: PublicTeam) {
		if (open.includes(t)) {
			open = open.filter((x) => x !== t);
			picked = picked.filter((k) => teamOfJob(k) !== t);
		} else open = [...open, t];
	}
	// Tick as many as you like; "Not sure yet" stands alone, so ticking it clears the rest and
	// ticking a job clears it. The server applies the same rule (pickJobs).
	function toggle(key: string, on: boolean) {
		if (!on) picked = picked.filter((k) => k !== key);
		else if (key === 'any') picked = ['any'];
		else picked = [...picked.filter((k) => k !== 'any' && k !== key), key];
	}
	// svelte-ignore state_referenced_locally
	let question = $state(values.question ?? '');
	// "This is for my child" (docs/GUARDIANS-PLAN.md): the child's first name only. Leaders OK it.
	let forChild = $state(false);
	let childFirst = $state('');
	let sending = $state(false);
	let checking = $state(false);
	let asking = $state(false);
	let stuck = $state(false);
	let check: Turnstile | undefined = $state();
	// Made once, so its "already waited" mark survives the re-renders while it waits.
	const beforeSend = waitForCheck(
		() => check,
		(b) => (checking = b)
	);
	// svelte-ignore state_referenced_locally
	let chosen = $state<string | null>(sunday);
	const chosenWords = $derived(chosen ? sundayWords(chosen) : '');
	$effect(() => onbusy?.(sending || checking));

	// A refused send goes to the first problem: the home page's form lands at the top of /try,
	// and on a phone the field in question is often off screen anyway. The wait lets a page
	// change finish its own scroll first.
	let formEl: HTMLFormElement | undefined = $state();
	$effect(() => {
		if (!Object.values(errors).some(Boolean)) return;
		const timer = setTimeout(() => {
			const bad = formEl?.querySelector<HTMLElement>('[aria-invalid="true"], .cerr, .err');
			bad?.focus({ preventScroll: true });
			bad?.scrollIntoView({ block: 'center' });
		}, 100);
		return () => clearTimeout(timer);
	});
</script>

<form
	bind:this={formEl}
	method="POST"
	action="/try"
	id="{idPrefix}-form"
	class="form"
	class:closing={layout === 'closing'}
	novalidate
	use:busyEnhance={{
		busy: (b) => (sending = b),
		reset: false,
		update: !onresult,
		before: beforeSend,
		after: (r) => {
			// A token is used once: a form still on screen needs a fresh one for another go.
			check?.reset();
			onresult?.(r, { job: picked.join(','), sunday: chosen });
		}
	}}
>
	{#if chosen}
		<input type="hidden" name="sunday" value={chosen} />
		<p class="picked">
			<Icon name="calendar" size={18} />
			<span>To shadow on <strong>{chosenWords}</strong></span>
			<button type="button" class="unpick" onclick={() => (chosen = null)}>Any Sunday</button>
		</p>
	{/if}
	{#if layout === 'closing'}
		{#if problem || stuck}
			<p class="problem" role="alert"><Icon name="clock" size={20} />{problem ?? CHECK_STUCK}</p>
		{/if}

		<fieldset class="step" aria-describedby={errors.job ? `${idPrefix}-job-err` : undefined}>
			<legend>
				<span class="num" aria-hidden="true">1</span>
				<span class="q">
					Which sounds like you?
					<span class="many">Pick as many as you like.</span>
				</span>
			</legend>
			{#if team === 'all'}{@render teamStep()}{/if}
			{#each shown as t (t)}
				<div
					class="tgrp"
					class:wait={!opened(t)}
					role="group"
					aria-labelledby="{idPrefix}-tg-{t}"
					style:--tone="var(--{TEAM_INFO[t].tone})"
					transition:expand
				>
					<p class="cgh" id="{idPrefix}-tg-{t}">
						<span class="dot" aria-hidden="true"></span>{TEAM_INFO[t].name}
					</p>
					<div class="tiles">
						{#each TEAM_INFO[t].jobs.filter(jobInUse) as k (k)}{@render tileChip(optOf(k))}{/each}
					</div>
				</div>
			{/each}
			<div class="tiles anyrow">{@render tileChip(anyOpt)}</div>
			{#if team !== 'all'}{@render teamStep()}{/if}
			{#if errors.job}<p class="cerr" id="{idPrefix}-job-err">{errors.job}</p>{/if}
		</fieldset>

		<fieldset class="step">
			<legend>
				<span class="num" aria-hidden="true">2</span>
				<span class="q">
					How do we reach you?
					<span class="many">An email or a phone number, whichever you would rather we use.</span>
				</span>
			</legend>
			<div class="pair">
				<Field
					label="Your name"
					id="{idPrefix}-name"
					name="name"
					autocomplete="name"
					maxlength={80}
					required
					bind:value={name}
					error={errors.name}
				/>
				<Field
					label="Email or phone"
					id="{idPrefix}-contact"
					name="contact"
					autocomplete="email"
					inputmode="email"
					autocapitalize="off"
					maxlength={120}
					required
					bind:value={contact}
					error={errors.contact}
				/>
			</div>
			<Field
				label="Anything you'd like to ask?"
				id="{idPrefix}-question"
				name="question"
				type="textarea"
				rows={3}
				max={500}
				optional
				hint="A leader answers it when they get in touch."
				bind:value={question}
				error={errors.question}
			/>
			{@render child()}
		</fieldset>

		<div class="trap" aria-hidden="true">
			<label>
				Leave this one empty
				<input type="text" name="website" tabindex="-1" autocomplete="off" />
			</label>
		</div>

		<div class="send">
			<Turnstile bind:this={check} bind:asking bind:stuck action="signup" eager={eagerCheck} />
			<Button type="submit" size="lg" iconEnd="arrow-right" full busy={sending || checking}>
				{checking && asking ? 'Check the box above to send' : 'Send it'}
			</Button>
			<p class="small">
				We only use this to get in touch about joining a team. Nothing to sign, and no pressure to
				come back.
			</p>
		</div>
	{:else}
		{#if problem || stuck}
			<p class="problem" role="alert"><Icon name="clock" size={20} />{problem ?? CHECK_STUCK}</p>
		{/if}

		<!-- Jobs first, then who you are (flow audit package 6): the same order as the closing band's
		     two steps, so the home form, /try and the dialog ask the same way. -->
		<fieldset class="jobs" aria-describedby={errors.job ? `${idPrefix}-job-err` : undefined}>
			<legend>
				Which jobs would you like to try? <span class="many">Pick as many as you like.</span>
			</legend>
			{#if team === 'all'}{@render teamStep()}{/if}
			{#each shown as t (t)}
				<div
					class="grp"
					class:wait={!opened(t)}
					role="group"
					aria-labelledby="{idPrefix}-grp-{t}"
					style:--tone="var(--{TEAM_INFO[t].tone})"
					transition:expand
				>
					<p class="gh" id="{idPrefix}-grp-{t}">
						<span class="dot" aria-hidden="true"></span>{TEAM_INFO[t].name}
					</p>
					<div class="opts">
						{#each TEAM_INFO[t].jobs.filter(jobInUse) as k (k)}{@render optChip(optOf(k))}{/each}
					</div>
				</div>
			{/each}
			<div class="grp"><div class="opts">{@render optChip(anyOpt)}</div></div>
			{#if team !== 'all'}{@render teamStep()}{/if}
			{#if errors.job}<p class="err" id="{idPrefix}-job-err">{errors.job}</p>{/if}
		</fieldset>

		<Field
			label="Your name"
			id="{idPrefix}-name"
			name="name"
			autocomplete="name"
			maxlength={80}
			required
			bind:value={name}
			error={errors.name}
		/>
		<Field
			label="Email or phone"
			id="{idPrefix}-contact"
			name="contact"
			hint="Whichever you would rather we use."
			autocomplete="email"
			inputmode="email"
			autocapitalize="off"
			maxlength={120}
			required
			bind:value={contact}
			error={errors.contact}
		/>

		<Field
			label="Anything you'd like to ask?"
			id="{idPrefix}-question"
			name="question"
			type="textarea"
			rows={3}
			max={500}
			optional
			hint="A leader answers it when they get in touch."
			bind:value={question}
			error={errors.question}
		/>
		{@render child()}

		<div class="trap" aria-hidden="true">
			<label>
				Leave this one empty
				<input type="text" name="website" tabindex="-1" autocomplete="off" />
			</label>
		</div>

		<div class="send">
			<Turnstile bind:this={check} bind:asking bind:stuck action="signup" eager={eagerCheck} />
			{#if !dock}
				<Button type="submit" size="lg" iconEnd="arrow-right" full busy={sending || checking}>
					{checking && asking ? 'Check the box above to send' : 'Send it'}
				</Button>
				<p class="small">
					We only use this to get in touch about joining a team. Nothing to sign, and no pressure to
					come back.
				</p>
			{/if}
		</div>
	{/if}
</form>

{#snippet teamStep()}
	<div class="teams" class:own={team !== 'all'}>
		<p class="tq" id="{idPrefix}-teams">
			{team === 'all' ? 'Open a team to see its jobs.' : 'Also interested in another team?'}
		</p>
		<div class="tbtns" role="group" aria-labelledby="{idPrefix}-teams">
			{#each toggles as t (t)}
				{@const info = TEAM_INFO[t]}
				<button
					type="button"
					class="tbtn"
					style:--tone="var(--{info.tone})"
					aria-pressed={open.includes(t)}
					onclick={() => toggleTeam(t)}
				>
					<span class="tbi" aria-hidden="true"><Icon name={info.icon} size={20} /></span>
					<span class="tbn">{info.name}</span>
					<span class="tbl">{layout === 'closing' ? info.short : info.line}</span>
				</button>
			{/each}
		</div>
	</div>
{/snippet}

{#snippet tileChip(c: Opt)}
	<label class="tile" class:any={c.key === 'any'}>
		<input
			type="checkbox"
			name="job"
			value={c.key}
			checked={picked.includes(c.key)}
			onchange={(e) => toggle(c.key, e.currentTarget.checked)}
		/>
		<span class="tic" aria-hidden="true">
			<Icon name={iconFor(c.key)} size={24} />
		</span>
		<span class="tnm">{c.name}</span>
		<span class="hint">{c.hint}</span>
		<span class="ttick" aria-hidden="true"><Icon name="check" size={14} stroke={3} /></span>
	</label>
{/snippet}

{#snippet optChip(c: Opt)}
	<label class="opt" class:any={c.key === 'any'}>
		<input
			type="checkbox"
			name="job"
			value={c.key}
			checked={picked.includes(c.key)}
			onchange={(e) => toggle(c.key, e.currentTarget.checked)}
		/>
		<span class="ic" style:color={toneOf(c.key)} aria-hidden="true">
			<Icon name={iconFor(c.key)} size={22} />
		</span>
		<span class="nm">{c.name}</span>
		<span class="hint">{c.hint}</span>
		<span class="tick" aria-hidden="true">
			<Icon name="check" size={12} stroke={3} />
		</span>
	</label>
{/snippet}

{#snippet child()}
	<Field
		label="This is for my child, who has no email of their own"
		id="{idPrefix}-forchild"
		name="forChild"
		type="checkbox"
		bind:checked={forChild}
	/>
	{#if forChild}
		<Field
			label="Your child's first name"
			id="{idPrefix}-childfirst"
			name="childFirst"
			maxlength={30}
			hint="Use your own email above. A leader will link them to you."
			bind:value={childFirst}
		/>
	{/if}
{/snippet}

<style>
	.form {
		display: grid;
		gap: var(--s-4);
	}
	.problem {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		color: var(--ink);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	.problem :global(svg) {
		flex: none;
		margin-top: var(--s-h);
		color: var(--warn);
	}
	/* The Sunday picked on a shadow tile: one line, on light and dark forms alike. */
	.picked {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin: 0;
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 var(--ring-w-1) color-mix(in srgb, currentColor 30%, transparent);
		line-height: var(--lh-body);
	}
	.picked :global(svg) {
		flex: none;
	}
	.picked span {
		flex: 1 1 12rem;
		min-width: 0;
	}
	.unpick {
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: inherit;
		font: inherit;
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.unpick:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	/* "Pick as many as you like.": quieter, on its own line under the question. */
	.many {
		display: block;
		font-weight: var(--w-regular);
		font-size: var(--t-sm);
	}
	legend {
		padding: 0;
		margin-bottom: var(--s-2);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.grp + .grp {
		margin-top: var(--s-3);
	}
	.gh {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	/* Compact chips, two to a row at every width, so the four Sunday jobs are a square and no chip
	   is left alone on a row. The hint stays for screen readers. "Not sure yet" has a row of its own. */
	.opts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.opt {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: max(48px, var(--tap));
		padding: var(--s-1) var(--s-3) var(--s-1) var(--s-2);
		border: 2px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		cursor: pointer;
		transition:
			border-color var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.opt.any {
		grid-column: 1 / -1;
	}
	.opt:hover {
		border-color: var(--ink3);
	}
	.opt:active {
		transform: scale(0.99);
	}
	.opt:has(input:checked) {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.opt:has(input:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	/* The checkbox itself is the whole chip; the tick on the right shows the choice. */
	input[type='checkbox'] {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.ic {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		flex: none;
		color: var(--pub-on-stage);
	}
	.tile:has(input:checked) .tic {
		color: var(--pub-stage);
	}
	.nm {
		min-width: 0;
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		color: var(--ink);
		overflow-wrap: break-word;
	}
	.hint {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	/* A tick box at the chip's end (polish pass, 2026-12-05; it used to hang off the corner and
	   only appear once chosen): an empty ring says the chip can be ticked, the filled tick that it is. */
	.tick {
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		flex: none;
		margin-left: auto;
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--ln2);
		color: transparent;
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-2) var(--ease-spring);
	}
	.opt:has(input:checked) .tick {
		background: var(--acc);
		box-shadow: none;
		color: var(--sf);
		transform: scale(1.08);
	}
	/* Phones: always two columns, so the icon steps aside and the names keep their room. */
	@media (max-width: 479.98px) {
		.opts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.ic {
			display: none;
		}
		.opt {
			padding-inline: var(--s-3);
		}
		.nm {
			font-size: var(--t-sm);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tick {
			transform: none;
		}
	}
	.err {
		margin-top: var(--s-2);
		color: var(--bad);
		font-weight: var(--w-semi);
	}
	.trap {
		position: absolute;
		left: -9999px; /* raw-ok: off-screen offset */
		width: 1px;
		height: 1px;
		overflow: hidden;
	}
	.send {
		display: grid;
		gap: var(--s-3);
	}
	.small {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}

	/* ---------- Layout "closing": two numbered steps on the dark closing band ---------- */
	/* No card. On the navy panel the tiles are dark-on-dark (a lighter navy face, a hairline), and
	   the chosen one is white: the brightest thing in the group. Icons take the tile's ink (job
	   colours are drawn for light surfaces and do not hold 3:1 on navy). Fields keep the light well. */
	.closing {
		gap: var(--pub-stack-2);
	}
	.closing .step {
		display: grid;
		gap: var(--s-4);
	}
	/* The step's number beside its question, and one quiet line under the question (polish pass,
	   2026-12-05): the line used to sit beside the question and wrapped into it on phones. */
	.closing legend {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		margin: 0 0 var(--s-4);
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		color: var(--pub-on-stage);
	}
	.q {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		padding-top: var(--s-h);
	}
	.closing .many {
		font-size: var(--t-base);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	/* A name or a contact is nowhere near its limit: the "0 of 80" counter stays out of the way
	   until it matters (near or over). The question box keeps its counter. */
	.form :global(.field:has(input) .count:not(.near):not(.over)) {
		display: none;
	}
	.num {
		display: grid;
		place-items: center;
		flex: none;
		width: 2rem;
		height: 2rem;
		border-radius: var(--r-pill);
		background: var(--pub-on-stage);
		color: var(--pub-stage);
		font-size: var(--t-base);
		font-weight: var(--w-heavy);
	}
	/* A job is a row, as a team and "Not sure yet" are: its icon, its name over what it is, and the
	   ring to tick. One column on a phone (in two, "ProPresenter" broke in half and what a job is
	   had to be hidden); two from 640px, where an odd last one takes the whole row. */
	.tiles {
		display: grid;
		gap: var(--pub-grid-gap);
	}
	@media (min-width: 640px) {
		.tiles {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.tile:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}
	}
	.tile {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-content: center;
		align-items: center;
		column-gap: var(--s-3);
		min-height: 4rem;
		min-width: 0;
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--side-line);
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--pub-stage) 82%, var(--pub-on-stage));
		color: var(--pub-on-stage);
		cursor: pointer;
		transition:
			border-color var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.tile:hover {
			border-color: color-mix(in srgb, var(--pub-on-stage) 55%, transparent);
		}
	}
	.tile:active {
		transform: scale(0.99);
	}
	.tile:has(input:checked) {
		border-color: var(--pub-on-stage);
		background: var(--pub-on-stage);
		color: var(--pub-stage);
	}
	.tile:has(input:focus-visible) {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 3px;
	}
	.tile input[type='checkbox'] {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.tic {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		flex: none;
	}
	.tnm {
		min-width: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		/* A long name wraps inside its row even with wider letter spacing (WCAG 1.4.12), rather than
		   running past its edge. */
		overflow-wrap: anywhere;
		hyphens: auto;
	}
	.tile .hint {
		position: static;
		grid-column: 2;
		width: auto;
		height: auto;
		overflow: visible;
		clip-path: none;
		white-space: normal;
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		color: var(--pub-quiet-on-stage);
	}
	.tile:has(input:checked) .hint {
		color: color-mix(in srgb, var(--pub-stage) 78%, var(--pub-on-stage));
	}
	.tic,
	.ttick {
		grid-row: 1 / span 2;
	}
	/* A tick box at the row's end, the way a list of things to tick looks: an empty ring that
	   says "you can pick this", filled with a tick once chosen (the white tile and the tick carry
	   the state, never colour alone). */
	.ttick {
		grid-column: 3;
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 var(--ring-w-2) color-mix(in srgb, var(--pub-on-stage) 55%, transparent);
		color: transparent;
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-2) var(--ease-spring);
	}
	.tile:has(input:checked) .ttick {
		background: var(--pub-stage);
		box-shadow: none;
		color: var(--pub-on-stage);
		transform: scale(1.08);
	}
	.pair {
		display: grid;
		gap: var(--pub-grid-gap);
	}
	/* Field (ui/Field.svelte) draws ink text for a light page: restate it for the band. */
	.closing .step :global(.label) {
		color: var(--pub-on-stage);
	}
	.closing .step :global(.hint),
	.closing .step :global(.label .opt) {
		color: var(--pub-quiet-on-stage);
	}
	/* The "0 of 80" counter: quiet on the band; near or over the limit it brightens (its words
	   and weight carry the state, so no status hue on the navy). */
	.closing .step :global(.count) {
		color: var(--pub-quiet-on-stage);
	}
	.closing .step :global(.count.near),
	.closing .step :global(.count.over) {
		color: var(--pub-on-stage);
	}
	.closing .step :global(.input) {
		background: var(--sf);
		border-color: transparent;
	}
	.closing .step :global(.input:focus-visible) {
		outline-color: var(--pub-on-stage);
		border-color: transparent;
	}
	.closing .step :global(.input[aria-invalid='true']) {
		border-color: var(--badbg);
	}
	/* Errors: the status tint pair (light on the light theme, dark on the dark one) so the words
	   keep their contrast on the navy. */
	.closing .step :global(.err),
	.cerr {
		align-self: start;
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--badbg);
		color: var(--badink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.cerr {
		margin: 0;
		justify-self: start;
	}
	.closing .send {
		justify-items: stretch;
	}
	.closing .send :global(.btn.primary) {
		background: var(--pub-on-stage);
		color: var(--pub-stage);
	}
	@media (hover: hover) {
		.closing .send :global(.btn.primary:hover) {
			background: color-mix(in srgb, var(--pub-on-stage) 88%, var(--pub-stage));
		}
	}
	.closing .send :global(.btn:focus-visible) {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 3px;
	}
	.closing .small {
		max-width: 34rem;
		color: var(--pub-quiet-on-stage);
	}
	@media (min-width: 720px) {
		.closing .send {
			justify-items: start;
		}
		.closing .send :global(.btn) {
			width: auto;
		}
	}
	@media (min-width: 1024px) {
		.pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			/* From the top: a problem under one field never moves the other. */
			align-items: start;
		}
	}
	/* Teams (2026-12-09): the team step, then one group per open team, its colour beside its name
	   (a dot, never colour alone). The page's own team needs no button: its group is always open. */
	.teams {
		display: grid;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.teams.own {
		margin: var(--s-4) 0 0;
	}
	/* The first paint is what the scripts will leave: the team buttons, and only the open teams'
	   jobs (on /try the whole list used to show, then fold away under the reader). With no scripts
	   it is every job, and no buttons that would do nothing. */
	@media (scripting: enabled) {
		.wait {
			display: none;
		}
	}
	@media (scripting: none) {
		.teams {
			display: none;
		}
	}
	/* On home and /try the step's own question already asks: this is only a quiet hint. */
	.teams:not(.own) .tq {
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--ink2);
	}
	.closing .teams:not(.own) .tq {
		color: var(--pub-quiet-on-stage);
	}
	.tq {
		margin: 0;
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		color: var(--ink);
	}
	.closing .tq {
		color: var(--pub-on-stage);
	}
	.tbtns {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
	}
	.tbtn {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		column-gap: var(--s-2);
		min-height: max(56px, var(--tap));
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--ln2);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition:
			box-shadow var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.tbtn:hover {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--tone);
	}
	.tbtn:active {
		transform: scale(0.99);
	}
	.tbtn[aria-pressed='true'] {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--tone);
		background: color-mix(in srgb, var(--tone) 12%, var(--sf));
	}
	.tbtn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tbi {
		grid-row: span 2;
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--tone) 16%, transparent);
		color: var(--tone);
	}
	.tbtn[aria-pressed='true'] .tbi {
		background: var(--tone);
		color: var(--sf);
	}
	.tbn {
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.tbl {
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		color: var(--ink2);
	}
	/* Side by side where there is room, as the same three are on the home page: one glance, three
	   equal choices. */
	@media (min-width: 640px) {
		.closing .tbtns {
			grid-template-columns: none;
			grid-auto-flow: column;
			grid-auto-columns: minmax(0, 1fr);
		}
		.closing .tbtn {
			grid-template-columns: minmax(0, 1fr);
			align-content: start;
			row-gap: var(--s-2);
			padding: var(--s-3);
		}
		.closing .tbi {
			grid-row: auto;
		}
	}
	.closing .tbtn {
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--side-line);
		background: color-mix(in srgb, var(--pub-stage) 82%, var(--pub-on-stage));
		color: var(--pub-on-stage);
	}
	.closing .tbtn:hover,
	.closing .tbtn[aria-pressed='true'] {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--pub-on-stage);
	}
	.closing .tbtn[aria-pressed='true'] {
		background: color-mix(in srgb, var(--pub-stage) 64%, var(--pub-on-stage));
	}
	.closing .tbi,
	.closing .tbtn[aria-pressed='true'] .tbi {
		background: var(--pub-on-stage);
		color: var(--pub-stage);
	}
	.closing .tbl {
		color: var(--pub-quiet-on-stage);
	}
	.gh,
	.cgh {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.dot {
		width: 0.625rem;
		height: 0.625rem;
		flex: none;
		border-radius: var(--r-pill);
		background: var(--tone);
	}
	.cgh {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--pub-quiet-on-stage);
	}
	.closing .dot {
		background: var(--pub-on-stage);
	}
	/* Not after a group that is still waiting: its space would come and go as the page loads. */
	.tgrp + .tgrp,
	.tgrp:not(.wait) ~ .anyrow {
		margin-top: var(--s-3);
	}
	@media (scripting: none) {
		.tgrp + .anyrow {
			margin-top: var(--s-3);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tbtn {
			transition: none;
		}
		.ttick {
			transform: none;
		}
		.tile {
			transition: none;
		}
		.tile:active {
			transform: none;
		}
	}
</style>
