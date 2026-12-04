<script lang="ts">
	// What your level unlocks, cosmetic only: a console accent for your ring and gauge, and the
	// ring's look. Locked ones say which level opens them. Choosing previews at once (the ring's
	// stroke fades to the new colour) and saves with the form; nothing here is a prize.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { xpRailStore } from '#lib/xp-rail.svelte.js';
	import Icon from '../Icon.svelte';
	import AvatarRing from './AvatarRing.svelte';
	import { ACCENTS, FRAMES, accentColor, type AccentId, type FrameId } from '#lib/rewards.js';
	import { levelDef } from '#lib/xp.js';

	let {
		name,
		level,
		accent,
		frame,
		message = ''
	}: { name: string; level: number; accent: AccentId; frame: FrameId; message?: string } = $props();

	let a = $state<AccentId>('');
	let f = $state<FrameId>('segments');
	$effect(() => {
		a = accent;
		f = frame;
	});
	let saving = $state(false);
</script>

<form
	method="POST"
	action="?/reward"
	class="rw"
	use:enhance={() => {
		saving = true;
		return async ({ update }) => {
			await update({ reset: false });
			await invalidateAll();
			// The ring in the top bar comes from the frame's own fetch (xp-rail.svelte.ts).
			await xpRailStore.refresh();
			saving = false;
		};
	}}
>
	<div class="prev">
		<AvatarRing {name} {level} accent={a} frame={f} size={72} />
		<p>
			<strong>Level {level}, {levelDef(level).title}</strong>
			<span>Your ring, in the top bar and on your page.</span>
		</p>
	</div>

	<fieldset>
		<legend>Console accent</legend>
		<div class="opts">
			{#each ACCENTS as o (o.id)}
				{@const locked = level < o.unlock}
				<label class="opt" class:on={a === o.id} class:locked style:--sw={accentColor(o.id, level)}>
					<input type="radio" name="accent" value={o.id} bind:group={a} disabled={locked} />
					<span class="sw" aria-hidden="true"></span>
					<span class="w">
						{o.label}
						{#if locked}<small><Icon name="lock" size={12} /> Level {o.unlock}</small>{/if}
					</span>
				</label>
			{/each}
		</div>
	</fieldset>

	<fieldset>
		<legend>Ring style</legend>
		<div class="opts">
			{#each FRAMES as o (o.id)}
				{@const locked = level < o.unlock}
				<label class="opt" class:on={f === o.id} class:locked>
					<input type="radio" name="frame" value={o.id} bind:group={f} disabled={locked} />
					<span class="w">
						{o.label}
						<small>
							{#if locked}<Icon name="lock" size={12} /> Level {o.unlock}{/if}
						</small>
					</span>
				</label>
			{/each}
		</div>
	</fieldset>

	<div class="foot">
		<button class="save" type="submit" disabled={saving}>
			{saving ? 'Saving' : 'Save my look'}
		</button>
		{#if message}<p role="status">{message}</p>{/if}
	</div>
</form>

<style>
	.rw {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.prev {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.prev p {
		margin: 0;
		display: flex;
		flex-direction: column;
	}
	.prev span {
		color: var(--ink2);
		font-size: var(--t-sm);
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
		font-weight: var(--w-bold);
	}
	.opts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.4rem), 1fr));
		gap: var(--s-2);
	}
	.opt {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			box-shadow var(--dur-1) var(--ease-out);
	}
	.opt.on {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.opt.locked {
		cursor: not-allowed;
		opacity: 0.7;
	}
	.opt input {
		position: absolute;
		inset: 0;
		opacity: 0;
		margin: 0;
		cursor: inherit;
	}
	.opt:has(input:focus-visible) {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.sw {
		flex-shrink: 0;
		width: 20px;
		height: 20px;
		border-radius: var(--r-pill);
		background: var(--sw);
		box-shadow: var(--ring-gap);
	}
	.w {
		display: flex;
		flex-direction: column;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.w small {
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		font-weight: var(--w-regular);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.foot {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		flex-wrap: wrap;
	}
	.foot p {
		margin: 0;
		color: var(--ink2);
	}
	.save {
		min-height: 44px;
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--btn);
		color: var(--btnink);
		font: inherit;
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.save:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 3px;
	}
	@media (prefers-reduced-motion: reduce) {
		.opt {
			transition: none;
		}
	}
</style>
