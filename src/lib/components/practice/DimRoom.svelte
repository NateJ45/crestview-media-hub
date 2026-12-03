<script lang="ts">
	// "Dim room": set shutter, aperture and ISO for a dark moment, watch the drawn viewfinder
	// follow the dials, take the shot and read the checks in words. Generic figures only.
	import Icon from '../Icon.svelte';
	import { Button, IconButton } from '../ui/index.js';
	import {
		allGood,
		APERTURES,
		dimRound,
		exposureOf,
		ISOS,
		judge,
		scoreShots,
		SHUTTERS,
		START,
		type DimCheck,
		type Settings
	} from '#lib/practice/dim-room.js';
	import { appear } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let {
		learn,
		round,
		finish
	}: {
		learn: boolean;
		round: number;
		finish: (score: number, notes?: string[]) => void;
	} = $props();

	const uid = $props.id();
	const list = $derived(dimRound(round * 41 + 9));
	let at = $state(0);
	let set = $state<Settings>({ ...START });
	let shots = $state(0);
	let taken = $state<DimCheck[] | null>(null);
	let counts: number[] = [];

	const scene = $derived(list[at]);
	const ev = $derived(exposureOf(scene, set));
	const blur = $derived(
		set.shutter < scene.minShutter ? (scene.minShutter - set.shutter) * 1.6 : 0
	);
	const soft = $derived(scene.minAperture > 0 && set.aperture < scene.minAperture);
	const dark = $derived(ev < 0 ? Math.min(0.85, -ev * 0.2) : 0);
	const bright = $derived(ev > 0 ? Math.min(0.85, ev * 0.22) : 0);
	const grain = $derived(set.iso === 4 ? 0.5 : set.iso === 3 ? 0.22 : 0);
	const good = $derived(taken ? allGood(taken) : false);
	const last = $derived(at + 1 >= list.length);

	function nudge(key: keyof Settings, by: number, max: number) {
		const v = Math.min(max, Math.max(0, set[key] + by));
		if (v === set[key]) return;
		set = { ...set, [key]: v };
		playSound('tick');
	}

	function take() {
		playSound('tick');
		shots += 1;
		taken = judge(scene, set);
		if (allGood(taken) && !learn) counts = [...counts, shots];
	}

	function next() {
		if (last) {
			if (!learn)
				return finish(scoreShots(counts).score, [
					`${counts.filter((t) => t === 1).length} of ${counts.length} got first shot.`
				]);
			at = 0;
		} else at += 1;
		set = { ...START };
		shots = 0;
		taken = null;
	}

	const rows = $derived([
		{
			key: 'shutter' as const,
			label: 'Shutter',
			value: SHUTTERS[set.shutter],
			max: SHUTTERS.length - 1,
			up: 'Faster shutter',
			down: 'Slower shutter',
			note: 'Faster freezes movement, lets in less light.'
		},
		{
			key: 'aperture' as const,
			label: 'Aperture',
			value: APERTURES[set.aperture],
			max: APERTURES.length - 1,
			up: 'Narrower aperture',
			down: 'Wider aperture (more light)',
			note: 'Wider lets in more light, narrower keeps more in focus.'
		},
		{
			key: 'iso' as const,
			label: 'ISO',
			value: ISOS[set.iso],
			max: ISOS.length - 1,
			up: 'Higher ISO',
			down: 'Lower ISO',
			note: 'Higher brightens the picture, adds grain.'
		}
	]);
</script>

<div class="dim">
	<div class="top">
		<div>
			<h3>{scene.title}</h3>
			<p class="what">{scene.what}</p>
		</div>
		<span class="count">{at + 1} of {list.length}</span>
	</div>

	{#if learn}
		<p class="hint"><Icon name="bulb" size={18} /> {scene.hint}</p>
	{/if}

	<div class="stage">
		<svg
			class="finder"
			viewBox="0 0 160 90"
			role="img"
			aria-label="Viewfinder preview: {ev === 0
				? 'bright enough'
				: ev < 0
					? 'too dark'
					: 'too bright'}{blur ? ', movement blurred' : ''}{grain ? ', grainy' : ''}{soft
				? ', back row soft'
				: ''}."
		>
			<defs>
				<filter id="{uid}-move" x="-20%" y="-20%" width="140%" height="140%">
					<feGaussianBlur stdDeviation={blur} />
				</filter>
				<filter id="{uid}-soft" x="-10%" y="-10%" width="120%" height="120%">
					<feGaussianBlur stdDeviation="1.6" />
				</filter>
				<filter id="{uid}-grain" x="0" y="0" width="100%" height="100%">
					<feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="3" />
					<feColorMatrix type="saturate" values="0" />
				</filter>
			</defs>
			<rect width="160" height="90" class="wall" />
			<rect y="68" width="160" height="22" class="floor" />

			{#if scene.subject === 'speaker'}
				<rect x="62" y="52" width="36" height="30" rx="2" class="stuff" />
				<circle cx="80" cy="30" r="9" class="figure" />
				<rect x="68" y="40" width="24" height="26" rx="8" class="figure" />
				<g class="move" filter={blur ? `url(#${uid}-move)` : undefined}>
					<circle cx="58" cy="56" r="4" class="skin" />
					<circle cx="102" cy="52" r="4" class="skin" />
					<path d="M68 48 L58 56 M92 46 L102 52" class="arm" />
				</g>
			{:else if scene.subject === 'singers'}
				<g filter={soft ? `url(#${uid}-soft)` : undefined}>
					{#each [30, 52, 74, 96, 118] as x (x)}
						<circle cx={x + 6} cy="24" r="5" class="figure" />
						<rect {x} y="30" width="12" height="16" rx="5" class="figure" />
					{/each}
				</g>
				{#each [22, 46, 70, 94, 118] as x (x)}
					<circle cx={x + 6} cy="44" r="5.5" class="figure" />
					<rect x={x - 1} y="50" width="14" height="18" rx="5" class="figure" />
				{/each}
				{#each [14, 40, 66, 92, 118, 144] as x (x)}
					<circle cx={x} cy="64" r="6.5" class="figure" />
					<rect x={x - 8} y="71" width="16" height="19" rx="6" class="figure" />
				{/each}
			{:else if scene.subject === 'band'}
				<ellipse cx="80" cy="66" rx="30" ry="6" class="stuff" />
				<circle cx="80" cy="30" r="7" class="figure" />
				<rect x="70" y="38" width="20" height="22" rx="7" class="figure" />
				<g class="move" filter={blur ? `url(#${uid}-move)` : undefined}>
					<path d="M72 44 L56 30 M88 44 L104 30" class="arm" />
					<circle cx="56" cy="30" r="3" class="skin" />
					<circle cx="104" cy="30" r="3" class="skin" />
				</g>
				<circle cx="30" cy="40" r="6" class="figure" />
				<rect x="22" y="48" width="16" height="30" rx="6" class="figure" />
				<circle cx="130" cy="40" r="6" class="figure" />
				<rect x="122" y="48" width="16" height="30" rx="6" class="figure" />
			{:else if scene.subject === 'candles'}
				{#each [28, 56, 84, 112, 134] as x, i (x)}
					<rect {x} y={52 + (i % 2) * 6} width="6" height="22" class="stuff" />
					<ellipse cx={x + 3} cy={48 + (i % 2) * 6} rx="3" ry="5" class="flame" />
				{/each}
				<circle cx="80" cy="28" r="8" class="figure" />
				<rect x="68" y="38" width="24" height="22" rx="8" class="figure" />
			{:else}
				<rect x="52" y="54" width="56" height="14" rx="6" class="stuff" />
				<ellipse cx="80" cy="54" rx="26" ry="5" class="water" />
				<circle cx="124" cy="30" r="8" class="figure" />
				<rect x="112" y="40" width="24" height="40" rx="8" class="figure" />
				<g class="move" filter={blur ? `url(#${uid}-move)` : undefined}>
					<path d="M114 48 L98 44" class="arm" />
					<path d="M96 46 L92 60 M98 47 L96 60 M94 46 L88 60" class="pour" />
				</g>
			{/if}

			<rect width="160" height="90" fill="#000" opacity={dark} class="veil" />
			<rect width="160" height="90" fill="#fff" opacity={bright} class="veil" />
			{#if grain}
				<rect
					width="160"
					height="90"
					filter="url(#{uid}-grain)"
					opacity={grain}
					style="mix-blend-mode: overlay"
				/>
			{/if}
			<path
				d="M8 8h10M8 8v10M152 8h-10M152 8v10M8 82h10M8 82v-10M152 82h-10M152 82v-10"
				class="mark"
			/>
		</svg>
	</div>

	<div class="side">
		{#each rows as r (r.key)}
			<div class="dial" role="group" aria-label={r.label}>
				<div class="dial-top">
					<IconButton
						icon="minus-circle"
						label={r.down}
						disabled={set[r.key] === 0}
						onclick={() => nudge(r.key, -1, r.max)}
					/>
					<div class="val">
						<small>{r.label}</small>
						<strong>{r.value}</strong>
					</div>
					<IconButton
						icon="plus"
						label={r.up}
						disabled={set[r.key] === r.max}
						onclick={() => nudge(r.key, 1, r.max)}
					/>
				</div>
				<p class="note">{r.note}</p>
			</div>
		{/each}

		<div aria-live="polite" class="live">
			{#if taken}
				<div class="result" in:appear>
					<ul class="checks">
						{#each taken as c (c.id)}
							<li class:ok={c.ok}>
								<Icon name={c.ok ? 'check' : 'info'} size={18} />
								<span><strong>{c.label}:</strong> {c.words}</span>
							</li>
						{/each}
					</ul>
					{#if good}
						<p class="line"><strong>Got it.</strong> Every check is good.</p>
					{:else}
						<p class="line">Not quite. Change a setting and take it again.</p>
					{/if}
				</div>
			{/if}
		</div>

		<div class="row">
			{#if good}
				<Button iconEnd="arrow-right" onclick={next}>
					{last ? (learn ? 'Start over' : 'See result') : 'Next one'}
				</Button>
			{:else}
				<Button icon="camera" onclick={take}>Take the shot</Button>
			{/if}
		</div>
	</div>
</div>

<style>
	.dim {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--finder-bg: #1b202b;
		--wall-fill: #6b7a93;
		--floor-fill: #4d5a70;
		--figure-fill: #2f3a50;
		--stuff-fill: #8a7355;
		--skin-fill: #e0b894;
		--flame-fill: #ffd37a;
		--water-fill: #8cc8e8;
		display: grid;
		gap: var(--s-3);
		align-content: start;
		grid-template-columns: minmax(0, 1fr);
	}
	p,
	h3 {
		margin: 0;
	}
	.top {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--s-3);
	}
	h3 {
		font-size: var(--t-md);
	}
	.what {
		color: var(--ink2);
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink3);
		white-space: nowrap;
	}
	.hint {
		display: flex;
		gap: var(--s-2);
		padding: var(--s-3);
		border: 2px solid var(--game-gold);
		border-radius: var(--r-sm);
		background: var(--sf);
	}
	.stage {
		display: grid;
	}
	.finder {
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-lg);
		background: var(--finder-bg);
		border: 2px solid var(--ln);
		overflow: hidden;
	}
	.wall {
		fill: var(--wall-fill);
	}
	.floor {
		fill: var(--floor-fill);
	}
	.figure {
		fill: var(--figure-fill);
	}
	.stuff {
		fill: var(--stuff-fill);
	}
	.skin {
		fill: var(--skin-fill);
	}
	.arm {
		stroke: var(--figure-fill);
		stroke-width: 4;
		stroke-linecap: round;
		fill: none;
	}
	.flame {
		fill: var(--flame-fill);
	}
	.water {
		fill: var(--water-fill);
	}
	.pour {
		stroke: var(--water-fill);
		stroke-width: 2;
		stroke-linecap: round;
		fill: none;
	}
	.mark {
		stroke: var(--white);
		stroke-width: 1.2;
		fill: none;
		opacity: 0.8;
	}
	.veil {
		transition: opacity var(--dur-3) var(--ease-out);
	}
	.side {
		display: grid;
		gap: var(--s-3);
		align-content: start;
	}
	.dial {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-2) var(--s-3);
		border: 2px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.dial-top {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
	}
	.val {
		display: grid;
		justify-items: center;
		line-height: var(--lh-head);
	}
	.val small {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.val strong {
		font-size: var(--t-lg);
	}
	.note {
		font-size: var(--t-sm);
		color: var(--ink3);
		text-align: center;
	}
	.checks {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.checks li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
		min-height: 44px;
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink2);
	}
	.checks li.ok {
		border-color: var(--game-gold);
		color: var(--ink);
	}
	.result {
		display: grid;
		gap: var(--s-2);
	}
	.line {
		font-weight: var(--w-semi);
	}
	.row {
		display: flex;
		justify-content: center;
		min-height: var(--btn-h);
		align-items: center;
	}
	@media (min-width: 720px) {
		.dim {
			grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
			column-gap: var(--s-4);
		}
		.top,
		.hint {
			grid-column: 1 / -1;
		}
		.stage {
			align-self: start;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.veil {
			transition: none;
		}
	}
</style>
