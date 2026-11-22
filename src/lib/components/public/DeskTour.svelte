<script lang="ts">
	// Learn: "A tour of the desk". A simplified drawing of each tool (drawn here, no product
	// screenshots or logos) with numbered spots, and the same spots as a numbered list, so
	// it reads without tapping. The one button that matters wears a ring. Phone first: the
	// drawing, then the list; from 900px the list sits beside the drawing.
	import { Badge } from '#lib/components/ui/index.js';
	import { desks, deskTourChecked, type DeskKey } from '#lib/content/desk-tour.js';

	let current = $state<DeskKey>('pp');
	let picked = $state<number | null>(null);
	const desk = $derived(desks.find((d) => d.key === current)!);
	const keySpot = $derived(desk.spots.find((s) => s.key)!);
	const tall = $derived(current === 'x32');

	function choose(k: DeskKey) {
		current = k;
		picked = null;
	}
	function pick(n: number) {
		picked = picked === n ? null : n;
	}
</script>

<div class="tour">
	<div class="tabs" role="group" aria-label="Choose a desk">
		{#each desks as d (d.key)}
			<button
				type="button"
				class="tab"
				class:on={current === d.key}
				aria-pressed={current === d.key}
				style:--j="var(--{d.job})"
				style:--jbg="var(--{d.job}bg)"
				onclick={() => choose(d.key)}
			>
				<span class="sq" aria-hidden="true"></span>{d.tab}
			</button>
		{/each}
	</div>

	<div class="body">
		<figure class="art" aria-label="{desk.name}, drawn simply, with numbered parts">
			<div class="frame" class:tall>
				{#if current === 'pp'}
					<svg viewBox="0 0 400 250" aria-hidden="true">
						<rect x="1" y="1" width="398" height="248" rx="12" class="case" />
						<rect x="1" y="1" width="398" height="20" rx="12" class="bar" />
						<!-- playlist -->
						<rect x="10" y="30" width="78" height="182" rx="6" class="well" />
						{#each [0, 1, 2, 3, 4, 5, 6] as i (i)}
							<rect
								x="16"
								y={40 + i * 24}
								width="66"
								height="16"
								rx="4"
								class={i === 2 ? 'row on' : 'row'}
							/>
						{/each}
						<!-- slide grid with group bars -->
						{#each [0, 1, 2] as r (r)}
							{#each [0, 1, 2] as c (c)}
								<rect
									x={98 + c * 66}
									y={32 + r * 60}
									width="58"
									height="40"
									rx="4"
									class={r === 1 && c === 0 ? 'slide live' : 'slide'}
								/>
								<rect x={106 + c * 66} y={44 + r * 60} width="40" height="4" rx="2" class="words" />
								<rect x={110 + c * 66} y={54 + r * 60} width="32" height="4" rx="2" class="words" />
								<rect
									x={98 + c * 66}
									y={74 + r * 60}
									width="58"
									height="6"
									rx="2"
									class={['g1', 'g2', 'g3'][(r + c) % 3]}
								/>
							{/each}
						{/each}
						<!-- preview and output switches -->
						<rect x="304" y="30" width="86" height="54" rx="6" class="slide" />
						<rect x="316" y="48" width="60" height="4" rx="2" class="words" />
						<rect x="322" y="58" width="48" height="4" rx="2" class="words" />
						<rect x="304" y="112" width="86" height="20" rx="5" class="onsw" />
						<rect x="304" y="140" width="86" height="20" rx="5" class="onsw" />
						<!-- bottom bar: clear -->
						<rect x="1" y="214" width="398" height="35" class="bar" />
						<rect x="170" y="218" width="60" height="26" rx="6" class="btn" />
						<rect x="320" y="218" width="64" height="26" rx="6" class="btn" />
					</svg>
				{:else if current === 'x32'}
					<svg viewBox="0 0 400 320" aria-hidden="true">
						<rect x="1" y="1" width="398" height="318" rx="12" class="case" />
						<!-- one channel strip, drawn large -->
						<rect x="40" y="14" width="100" height="296" rx="8" class="well" />
						<rect x="52" y="24" width="76" height="34" rx="4" class="scribble" />
						<rect x="62" y="36" width="56" height="8" rx="2" class="words" />
						<rect x="58" y="86" width="64" height="28" rx="6" class="btn" />
						<rect x="58" y="136" width="64" height="28" rx="6" class="solo" />
						<rect x="58" y="186" width="64" height="28" rx="6" class="mute" />
						<rect x="86" y="228" width="8" height="76" rx="4" class="track" />
						<rect x="72" y="256" width="36" height="18" rx="3" class="cap" />
						<!-- the other strips, faint -->
						{#each [0, 1] as i (i)}
							<rect x={208 + i * 46} y="14" width="38" height="296" rx="6" class="ghost" />
						{/each}
						<!-- main -->
						<rect x="318" y="14" width="68" height="296" rx="8" class="well" />
						<rect x="348" y="228" width="8" height="76" rx="4" class="track" />
						<rect x="334" y="240" width="36" height="18" rx="3" class="cap" />
					</svg>
				{:else}
					<svg viewBox="0 0 400 250" aria-hidden="true">
						<rect x="1" y="1" width="398" height="248" rx="12" class="case" />
						<!-- live row (red) and next row (green), as on the switcher -->
						{#each [0, 1, 2, 3] as i (i)}
							<rect
								x={20 + i * 55}
								y="40"
								width="45"
								height="30"
								rx="5"
								class={i === 0 ? 'btn live' : 'btn'}
							/>
							<rect
								x={20 + i * 55}
								y="120"
								width="45"
								height="30"
								rx="5"
								class={i === 2 ? 'btn next' : 'btn'}
							/>
						{/each}
						<!-- cut and auto -->
						<rect x="296" y="30" width="88" height="50" rx="8" class="btn" />
						<rect x="296" y="110" width="88" height="50" rx="8" class="btn" />
						<!-- stream sound level -->
						<rect x="20" y="198" width="210" height="34" rx="6" class="well" />
						{#each Array.from({ length: 12 }, (_, i) => i) as i (i)}
							<rect
								x={28 + i * 16}
								y="206"
								width="12"
								height="18"
								rx="2"
								class={i < 8 ? 'seg' : 'seg off'}
							/>
						{/each}
					</svg>
				{/if}

				{#each desk.spots as s (s.n)}
					<button
						type="button"
						class="spot"
						class:key={s.key}
						class:picked={picked === s.n}
						style:left="{s.x}%"
						style:top="{s.y}%"
						aria-label="{s.n}. {s.title}"
						aria-controls="desk-spot-{desk.key}-{s.n}"
						aria-expanded={picked === s.n}
						onclick={() => pick(s.n)}
					>
						{s.n}
					</button>
				{/each}
			</div>
			<figcaption>
				{#if !deskTourChecked}<Badge tone="warn">Being checked</Badge>{/if}
				<span>Drawn simply from the makers' guides. Ours may look a little different.</span>
			</figcaption>
		</figure>

		<div class="side">
			<h3 class="name">{desk.name}</h3>
			<p class="what">{desk.what}</p>
			<p class="one">
				<span class="ring" aria-hidden="true">{keySpot.n}</span>
				<span><strong>The one button that matters: {keySpot.title}.</strong> {keySpot.text}</span>
			</p>
			<ol class="spots">
				{#each desk.spots as s (s.n)}
					<li id="desk-spot-{desk.key}-{s.n}" class:picked={picked === s.n}>
						<button type="button" class="row-btn" onclick={() => pick(s.n)}>
							<span class="num" class:key={s.key} aria-hidden="true">{s.n}</span>
							<span class="t">{s.title}</span>
						</button>
						<p class="txt">{s.text}</p>
					</li>
				{/each}
			</ol>
		</div>
	</div>
</div>

<style>
	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-5);
	}
	.tab {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: var(--btn-h);
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: inset 0 0 0 1px var(--ln2);
		color: var(--ink);
		font: 600 var(--t-base) / 1 var(--sans);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.tab:active {
		transform: scale(0.97);
	}
	.tab.on {
		background: var(--jbg);
		color: var(--j);
		box-shadow: inset 0 0 0 2px var(--j);
	}
	.sq {
		width: 10px;
		height: 10px;
		border-radius: 2px;
		background: var(--j);
	}
	.body {
		display: grid;
		gap: var(--s-6);
	}
	@media (min-width: 900px) {
		.body {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			align-items: start;
		}
	}
	figure {
		margin: 0;
	}
	.frame {
		position: relative;
		aspect-ratio: 400 / 250;
	}
	.frame.tall {
		aspect-ratio: 400 / 320;
		max-width: 520px;
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	.case {
		fill: var(--sf);
		stroke: var(--ln2);
	}
	.bar {
		fill: var(--sf2);
	}
	.well {
		fill: var(--sf2);
		stroke: var(--ln);
	}
	.row {
		fill: var(--ln);
	}
	.row.on {
		fill: var(--pp);
	}
	.slide {
		fill: var(--chrome);
	}
	.slide.live {
		stroke: var(--sky);
		stroke-width: 3;
	}
	.words {
		fill: var(--side-ink-strong);
		opacity: 0.75;
	}
	.g1 {
		fill: var(--ppsolid);
	}
	.g2 {
		fill: var(--camsolid);
	}
	.g3 {
		fill: var(--ink3);
	}
	.onsw {
		fill: var(--ok);
	}
	.btn {
		fill: var(--sf2);
		stroke: var(--ln2);
	}
	.btn.live,
	.mute {
		fill: var(--live);
		stroke: none;
	}
	.btn.next {
		fill: var(--next);
		stroke: none;
	}
	.solo {
		fill: var(--warnbg);
		stroke: var(--warn);
	}
	.scribble {
		fill: var(--soundsolid);
	}
	.track {
		fill: var(--ink3);
	}
	.cap {
		fill: var(--ink2);
	}
	.ghost {
		fill: var(--sf2);
		opacity: 0.6;
	}
	.seg {
		fill: var(--soundsolid);
	}
	.seg.off {
		fill: var(--ln);
	}

	/* The numbered spots: 44px targets over the drawing. */
	.spot {
		position: absolute;
		translate: -50% -50%;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--acc);
		color: var(--btnink);
		font: 700 var(--t-base) / 1 var(--sans);
		box-shadow:
			0 0 0 3px var(--sf),
			var(--e-2);
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.spot:active {
		transform: scale(0.94);
	}
	.spot.key {
		box-shadow:
			0 0 0 3px var(--sf),
			0 0 0 7px var(--warn),
			var(--e-2);
	}
	.spot.picked {
		background: var(--sky);
	}
	@media (prefers-reduced-motion: no-preference) {
		.spot.key {
			animation: ring 2.4s var(--ease-in-out) infinite;
		}
	}
	@keyframes ring {
		50% {
			box-shadow:
				0 0 0 3px var(--sf),
				0 0 0 11px color-mix(in srgb, var(--warn) 40%, transparent),
				var(--e-2);
		}
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-top: var(--s-4);
		color: var(--ink2);
	}

	.name {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-lg);
	}
	.what {
		margin-top: var(--s-2);
		color: var(--ink2);
	}
	.one {
		display: flex;
		gap: var(--s-3);
		margin-top: var(--s-4);
		padding: var(--s-4);
		border-radius: var(--r-md);
		background: var(--warnbg);
		color: var(--ink);
	}
	.ring {
		flex: none;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--acc);
		color: var(--btnink);
		font-weight: 700;
		box-shadow: 0 0 0 3px var(--warn);
	}
	.spots {
		list-style: none;
		margin: var(--s-5) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.spots li {
		border-radius: var(--r-md);
		padding: var(--s-2) var(--s-3) var(--s-3);
		transition: background var(--dur-2) var(--ease-out);
	}
	.spots li.picked {
		background: var(--skybg);
	}
	.row-btn {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink);
		font: 700 var(--t-base) / 1.3 var(--sans);
		text-align: left;
		cursor: pointer;
	}
	.num {
		flex: none;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--accbg);
		color: var(--acc);
		font-weight: 700;
	}
	.num.key {
		box-shadow: 0 0 0 2px var(--warn);
	}
	.txt {
		padding-left: calc(32px + var(--s-3));
		color: var(--ink2);
	}
</style>
