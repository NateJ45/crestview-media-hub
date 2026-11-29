<script lang="ts">
	// The "Try a Sunday" sign-up form: name, email or phone, which job. It posts to the
	// /try page's action from any public page and works without JavaScript. The hidden
	// "website" field is a trap for bots; people never see or reach it. With scripts the post
	// goes through busyEnhance: the button spins and a second tap is dropped.
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { ActionResult } from '$app/forms';
	import { jobIcon } from '#lib/content/jobs.js';
	import type { JobKey } from '#lib/content/hub.js';

	type Choice = 'any' | JobKey;

	let {
		values = {},
		errors = {},
		problem = null,
		job = 'any',
		idPrefix = 'try',
		onresult
	}: {
		values?: { name?: string; contact?: string; job?: string };
		errors?: { name?: string; contact?: string; job?: string };
		problem?: string | null;
		/** The job to tick first (from a link like /try?job=sound). */
		job?: Choice;
		/** Unique per page when two forms could share one. */
		idPrefix?: string;
		/** In a dialog: the caller draws the answer itself (no navigation) and hears every result. */
		onresult?: (result: ActionResult) => void;
	} = $props();

	const choices: { key: Choice; name: string; hint: string }[] = [
		{ key: 'any', name: 'Not sure yet', hint: 'Come and see what suits you' },
		{ key: 'sound', name: 'Sound', hint: 'What everyone hears' },
		{ key: 'pp', name: 'ProPresenter', hint: 'The words on the screens' },
		{ key: 'stream', name: 'Stream', hint: 'The service, sent home' },
		{ key: 'cam', name: 'Camera', hint: 'What people at home see' },
		{ key: 'photo', name: 'Photos', hint: 'Services and events, for socials and print' },
		{ key: 'video', name: 'Video', hint: 'Filming and cutting short clips' }
	];
	const pick = (...keys: Choice[]) => choices.filter((c) => keys.includes(c.key));
	const groups = [
		{ id: 'any', title: '', items: pick('any') },
		{ id: 'tech', title: 'Sunday tech', items: pick('sound', 'pp', 'stream', 'cam') },
		{ id: 'creative', title: 'Creative team', items: pick('photo', 'video') }
	];
	// svelte-ignore state_referenced_locally
	let name = $state(values.name ?? '');
	// svelte-ignore state_referenced_locally
	let contact = $state(values.contact ?? '');
	// svelte-ignore state_referenced_locally
	let picked = $state<string>(values.job ?? job);
	let sending = $state(false);
</script>

<form
	method="POST"
	action="/try"
	class="form"
	novalidate
	use:busyEnhance={{
		busy: (b) => (sending = b),
		reset: false,
		update: !onresult,
		after: onresult
	}}
>
	{#if problem}
		<p class="problem" role="alert"><Icon name="clock" size={20} />{problem}</p>
	{/if}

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

	<fieldset class="jobs" aria-describedby={errors.job ? `${idPrefix}-job-err` : undefined}>
		<legend>Which job would you like to try?</legend>
		{#each groups as g (g.id)}
			<div
				class="grp"
				role={g.title ? 'group' : undefined}
				aria-labelledby={g.title ? `${idPrefix}-grp-${g.id}` : undefined}
			>
				{#if g.title}<p class="gh" id="{idPrefix}-grp-{g.id}">{g.title}</p>{/if}
				<div class="opts">
					{#each g.items as c (c.key)}
						<label class="opt" class:any={c.key === 'any'}>
							<input type="radio" name="job" value={c.key} bind:group={picked} />
							<span
								class="ic"
								style:color={c.key === 'any' ? 'var(--acc)' : `var(--${c.key})`}
								aria-hidden="true"
							>
								<Icon name={c.key === 'any' ? 'heart' : jobIcon[c.key]} size={22} />
							</span>
							<span class="nm">{c.name}</span>
							<span class="hint">{c.hint}</span>
							<span class="tick" aria-hidden="true">
								<Icon name="check" size={12} stroke={3} />
							</span>
						</label>
					{/each}
				</div>
			</div>
		{/each}
		{#if errors.job}<p class="err" id="{idPrefix}-job-err">{errors.job}</p>{/if}
	</fieldset>

	<div class="trap" aria-hidden="true">
		<label>
			Leave this one empty
			<input type="text" name="website" tabindex="-1" autocomplete="off" />
		</label>
	</div>

	<div class="send">
		<Button type="submit" size="lg" iconEnd="arrow-right" full busy={sending}>Send it</Button>
		<p class="small">
			We only use this to get in touch about the Media Team. Nothing to sign, and no pressure to
			come back.
		</p>
	</div>
</form>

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
		border-radius: var(--r-md);
		background: var(--warnbg);
		color: var(--ink);
		font-weight: 600;
		line-height: 1.45;
	}
	.problem :global(svg) {
		flex: none;
		margin-top: 3px;
		color: var(--warn);
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		padding: 0;
		margin-bottom: var(--s-2);
		font-weight: 700;
		color: var(--ink);
	}
	.grp + .grp {
		margin-top: var(--s-3);
	}
	.gh {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--ink2);
	}
	/* Compact chips, as many to a row as fit (two on a phone, three on a wide form), so the form
	   stays about one screen. The hint stays for screen readers. "Not sure yet" has a row of its own. */
	.opts {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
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
		border-radius: var(--r-md);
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
	/* The radio itself is the whole chip; the tick on the right shows the choice. */
	input[type='radio'] {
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
	}
	.nm {
		min-width: 0;
		font-weight: 700;
		line-height: 1.2;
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
	/* The tick sits on the chip's corner, so it takes no room from the name. */
	.tick {
		position: absolute;
		top: -7px;
		right: -7px;
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		flex: none;
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--sf);
		opacity: 0;
		transform: scale(0.6);
		transition:
			opacity var(--dur-1) var(--press),
			transform var(--dur-2) var(--ease-spring);
	}
	.opt:has(input:checked) .tick {
		opacity: 1;
		transform: none;
	}
	/* Phones: always two columns, so the icon steps aside and the names keep their room. */
	@media (max-width: 479px) {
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
		font-weight: 600;
	}
	.trap {
		position: absolute;
		left: -9999px;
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
		line-height: 1.5;
		color: var(--ink2);
	}
</style>
