<script lang="ts">
	// "Find the fault": a generic drawn desk in the hub's console style. Read the symptom, tap
	// the control that explains it. Every control is a real button with its state in words.
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import {
		controlHelp,
		controlName,
		deskWords,
		faderWords,
		FAULTS,
		scoreFaults,
		type ControlId
	} from '#lib/practice/find-fault.js';
	import { shuffled } from '#lib/practice/drills.js';
	import { appear } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let {
		learn,
		round,
		guides = [],
		finish
	}: {
		learn: boolean;
		round: number;
		guides?: { slug: string; title: string }[];
		finish: (score: number, notes?: string[]) => void;
	} = $props();

	const ROUND = 5;
	const list = $derived(shuffled(FAULTS, round * 13 + 5).slice(0, ROUND));
	let at = $state(0);
	let tries = $state(0);
	let solved = $state(false);
	let wrong = $state<ControlId[]>([]);
	let said = $state('');
	let counts: number[] = [];

	const fault = $derived(list[at]);
	const desk = $derived(fault.desk);
	const guide = $derived(guides.find((g) => g.slug === fault.guide));

	function tap(id: ControlId) {
		if (solved) return;
		playSound('tick');
		if (learn) {
			said = `${cap(controlName(desk, id))}: ${controlHelp(id)}`;
			if (id === fault.answer) solved = true;
			return;
		}
		tries += 1;
		if (id === fault.answer) {
			solved = true;
			said = '';
			counts = [...counts, tries];
		} else {
			wrong = [...wrong, id];
			said = `Not ${controlName(desk, id)}. ${controlHelp(id)}`;
		}
	}
	const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

	function next() {
		if (at + 1 >= list.length) {
			if (learn) at = 0;
			else {
				const s = scoreFaults(counts);
				return finish(s.score, [
					`${counts.filter((t) => t === 1).length} of ${counts.length} found on the first tap.`
				]);
			}
		} else at += 1;
		tries = 0;
		solved = false;
		wrong = [];
		said = '';
	}

	const state_ = (id: ControlId) =>
		solved && id === fault.answer ? 'found' : wrong.includes(id) ? 'tried' : '';
</script>

{#snippet strip(id: string, name: string, muted: boolean, fader: number, level: number | null)}
	<div class="strip" class:main={id === 'main'}>
		<span class="name">{name}</span>
		<span class="meter" aria-hidden="true">
			{#each [90, 75, 60, 45, 30, 15] as step (step)}
				<i class:lit={(level ?? (muted ? 0 : fader * 0.75)) >= step}></i>
			{/each}
		</span>
		<button
			type="button"
			class="mute {state_(id === 'main' ? 'main-mute' : `mute:${id}`)}"
			class:on={muted}
			aria-label="{name} mute, {muted ? 'muted' : 'not muted'}"
			onclick={() => tap(id === 'main' ? 'main-mute' : `mute:${id}`)}
		>
			<i aria-hidden="true"></i>
			{muted ? 'Muted' : 'Mute'}
		</button>
		<button
			type="button"
			class="fader {state_(id === 'main' ? 'main-fader' : `fader:${id}`)}"
			aria-label="{name} fader, {faderWords(fader)}"
			onclick={() => tap(id === 'main' ? 'main-fader' : `fader:${id}`)}
		>
			<span class="track" aria-hidden="true">
				<span class="mark"></span>
				<span class="knob" style:bottom="calc({fader}% - {fader * 0.14}px)"></span>
			</span>
			<small>{faderWords(fader)}</small>
		</button>
	</div>
{/snippet}

<div class="fault">
	<div class="top">
		<p class="symptom"><Icon name="alert" size={18} /> {fault.symptom}</p>
		<span class="count">{at + 1} of {list.length}</span>
	</div>

	<div class="desk" role="group" aria-label="Mixing desk">
		<div class="switches">
			<button
				type="button"
				class="sw {state_('layer')}"
				onclick={() => tap('layer')}
				aria-label="Channel bank, showing bank {desk.layer}"
			>
				<Icon name="layers" size={16} /> Bank {desk.layer}
			</button>
			<button
				type="button"
				class="sw {state_('sends')}"
				class:on={desk.sendsOnFaders}
				onclick={() => tap('sends')}
				aria-label="Sends on faders, {desk.sendsOnFaders ? 'on' : 'off'}"
			>
				<i aria-hidden="true"></i> Sends on faders: {desk.sendsOnFaders ? 'On' : 'Off'}
			</button>
		</div>
		<div class="strips">
			{#each desk.channels as c (c.id)}
				{@render strip(c.id, c.name, c.muted, c.fader, c.level)}
			{/each}
			{@render strip('main', 'Main', desk.main.muted, desk.main.fader, null)}
		</div>
	</div>

	<details>
		<summary>The desk in words</summary>
		<ul class="words">
			{#each deskWords(desk) as w (w)}<li>{w}</li>{/each}
		</ul>
	</details>

	<div aria-live="polite">
		{#if said && !solved}<p class="said">{said}</p>{/if}
		{#if solved}
			<div class="answer" in:appear>
				<p>
					<Icon name="check" size={18} />
					<strong>It was {controlName(desk, fault.answer)}.</strong>
					{fault.explain}
				</p>
				{#if guide}<a href="/wiki/{guide.slug}">Read: {guide.title}</a>{/if}
			</div>
		{/if}
	</div>

	<div class="row">
		{#if solved}
			<Button iconEnd="arrow-right" onclick={next}>
				{at + 1 >= list.length ? (learn ? 'Start over' : 'See result') : 'Next fault'}
			</Button>
		{:else if learn}
			<Button variant="secondary" onclick={() => (solved = true)}>Show me</Button>
		{:else}
			<p class="count">Tap the control that explains it.</p>
		{/if}
	</div>
</div>

<style>
	.fault {
		display: grid;
		gap: var(--s-3);
		align-content: start;
	}
	p {
		margin: 0;
	}
	.top {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.symptom {
		display: flex;
		gap: var(--s-2);
		font-weight: 700;
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink3);
		white-space: nowrap;
	}
	/* The console face is dark in both themes, like the other console tiles. */
	.desk {
		--face: #12151c;
		--strip: #1b202b;
		--edge: #313a4b;
		--text: #e8ebf2;
		--dim: #a7aebb;
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--face);
		color: var(--text);
	}
	.switches {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	button {
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--text);
		background: var(--face);
		border: 1px solid var(--edge);
		border-radius: var(--r-sm);
		min-height: var(--btn-h);
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			border-color var(--dur-2) var(--ease-out);
	}
	button:active {
		transform: scale(0.97);
	}
	button:focus-visible {
		outline: 3px solid #8ccbf5;
		outline-offset: 2px;
	}
	.sw {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: 0 var(--s-3);
	}
	.sw i,
	.mute i {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: #4a5366;
	}
	.sw.on i,
	.mute.on i {
		background: #ffb347;
		box-shadow: 0 0 6px #ffb347;
	}
	.strips {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.strip {
		display: grid;
		gap: var(--s-2);
		justify-items: stretch;
		padding: var(--s-2);
		border-radius: var(--r-sm);
		background: var(--strip);
		min-width: 0;
	}
	/* The Main strip looks like the others (a tint read as "this is the answer" on every fault);
	   only a gap sets it apart. */
	.strip.main {
		margin-left: var(--s-2);
	}
	.name {
		text-align: center;
		font-weight: 700;
		font-size: var(--t-sm);
	}
	.meter {
		display: grid;
		gap: 2px;
	}
	.meter i {
		height: 5px;
		border-radius: 2px;
		background: #2c3444;
	}
	.meter i.lit {
		background: #5ed7e5;
	}
	.mute {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		padding: 0;
	}
	.mute.on {
		border-color: #ffb347;
	}
	.fader {
		display: grid;
		justify-items: center;
		gap: var(--s-1);
		padding: var(--s-2) 0;
	}
	.track {
		position: relative;
		width: 6px;
		height: 6.5rem;
		border-radius: 3px;
		background: #05070b;
	}
	.mark {
		position: absolute;
		left: -9px;
		right: -9px;
		bottom: calc(75% - 6px);
		height: 1px;
		background: var(--dim);
	}
	.knob {
		position: absolute;
		left: -11px;
		width: 28px;
		height: 14px;
		border-radius: 3px;
		background: linear-gradient(#e8ebf2 45%, #12151c 45% 55%, #e8ebf2 55%);
		transition: bottom var(--dur-3) var(--ease-out);
	}
	small {
		color: var(--dim);
		font-size: var(--t-xs);
		line-height: 1.2;
		min-height: 2.4em;
		font-weight: 500;
	}
	.desk button.found {
		border-color: #8ec1ff;
		box-shadow: 0 0 0 2px #8ec1ff;
	}
	.desk button.tried {
		border-style: dashed;
		opacity: 0.65;
	}
	@media (max-width: 700px) {
		.strips {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.track {
			height: 3rem;
		}
		.meter {
			display: none;
		}
		.strip {
			grid-template-rows: auto auto 1fr;
		}
	}
	@media (pointer: coarse) {
		button {
			min-height: var(--tap);
		}
	}
	summary {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		cursor: pointer;
		font-weight: 600;
		color: var(--acc);
	}
	.words {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.said {
		color: var(--warn);
		font-weight: 600;
	}
	.answer {
		display: grid;
		gap: var(--s-1);
	}
	.answer a {
		color: var(--acc);
		font-weight: 600;
	}
	.row {
		display: flex;
		justify-content: center;
		min-height: var(--btn-h);
		align-items: center;
	}
</style>
