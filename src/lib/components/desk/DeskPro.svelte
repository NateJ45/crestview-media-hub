<script lang="ts">
	// The desk tour's slides computer: ProPresenter's Show window, laid out as the maker's guide
	// describes it ("Understanding the ProPresenter user interface"): the toolbar with Audience
	// and Stage on the right, Library and Playlist on the left, the slides in the middle with a
	// group colour under each, the live preview top right with the clear buttons beside it, show
	// controls under it and the media bin along the bottom. Our own simplified drawing in the
	// --hw tokens, no screenshot or logo. Units are the viewBox's (1000 by 600).
	const modes = ['Show', 'Edit', 'Reflow', 'Bible'];
	const playlist = [
		'Welcome',
		'Opening song',
		'Prayer',
		'Reading',
		'Hymn',
		'Sermon',
		'Closing song',
		'Notices'
	];
	const groups = [
		{ t: 'Verse 1', g: 1 },
		{ t: 'Verse 1', g: 1 },
		{ t: 'Chorus', g: 2 },
		{ t: 'Verse 2', g: 1 },
		{ t: 'Verse 2', g: 1 },
		{ t: 'Chorus', g: 2 },
		{ t: 'Bridge', g: 3 },
		{ t: 'Chorus', g: 2 },
		{ t: 'Chorus', g: 2 }
	];
	const clears = ['Audio', 'Messages', 'Props', 'Announce', 'Slide', 'Media', 'Live video'];
	const tools = [
		{ x: 812, t: 'Live' },
		{ x: 864, t: 'Audience', on: true },
		{ x: 916, t: 'Stage' }
	];
	/** The live slide (outlined, as on the screens now). */
	const LIVE = 2;
</script>

<svg viewBox="0 0 1000 600" aria-hidden="true" class="pro">
	<rect x="1" y="1" width="998" height="598" rx="14" class="win" />

	<!-- toolbar -->
	<path d="M1 15a14 14 0 0 1 14-14h970a14 14 0 0 1 14 14v53H1z" class="bar" />
	{#each [24, 64, 104] as x (x)}
		<rect x={x - 12} y="16" width="28" height="24" rx="6" class="tool" />
	{/each}
	<text x="62" y="58" class="small" font-size="9">Search · Text · Theme</text>
	<rect x="330" y="16" width="300" height="32" rx="8" class="seg" />
	{#each modes as m, i (m)}
		{#if i === 0}<rect x={332 + i * 74} y="18" width="74" height="28" rx="6" class="seg-on" />{/if}
		<text x={369 + i * 74} y="37" class="segt" class:on={i === 0} font-size="12">{m}</text>
	{/each}
	{#each tools as t (t.t)}
		<rect x={t.x - 20} y="12" width="40" height="30" rx="7" class="tool" class:on={t.on} />
		<rect x={t.x - 9} y="20" width="18" height="12" rx="2" class="glyph" class:on={t.on} />
		<text x={t.x} y="58" class="small" class:onword={t.on} font-size="9">{t.t}</text>
	{/each}

	<!-- library and playlist -->
	<rect x="1" y="68" width="200" height="531" class="side" />
	<text x="16" y="92" class="head" font-size="11">LIBRARY</text>
	<rect x="12" y="102" width="178" height="22" rx="5" class="item" />
	<text x="22" y="117" class="itemt" font-size="11">Songs</text>
	<text x="16" y="150" class="head" font-size="11">PLAYLIST · SUNDAY</text>
	{#each playlist as p, i (p)}
		<rect x="12" y={160 + i * 30} width="178" height="26" rx="5" class="item" class:on={i === 1} />
		<text x="22" y={177 + i * 30} class="itemt" class:on={i === 1} font-size="11">{p}</text>
	{/each}

	<!-- slides -->
	<rect x="201" y="68" width="499" height="372" class="main" />
	<text x="216" y="92" class="head" font-size="11">OPENING SONG</text>
	{#each groups as s, i (i)}
		{@const x = 216 + (i % 3) * 160}
		{@const y = 104 + Math.floor(i / 3) * 110}
		<rect {x} {y} width="148" height="83" rx="3" class="slide" />
		<rect x={x + 30} y={y + 30} width="88" height="6" rx="3" class="words" />
		<rect x={x + 40} y={y + 44} width="68" height="6" rx="3" class="words" />
		<rect {x} y={y + 85} width="148" height="17" rx="3" class="grp grp{s.g}" />
		<text x={x + 6} y={y + 97} class="grpt" font-size="9">{i + 1} {s.t}</text>
		{#if i === LIVE}
			<rect x={x - 3} y={y - 3} width="154" height="108" rx="5" class="live" />
		{/if}
	{/each}

	<!-- media bin -->
	<rect x="201" y="440" width="499" height="159" class="bin" />
	<text x="216" y="462" class="head" font-size="11">MEDIA</text>
	{#each [0, 1, 2, 3, 4] as i (i)}
		<rect x={216 + i * 96} y="474" width="84" height="48" rx="3" class="thumb" />
	{/each}

	<!-- preview, the clear buttons beside it, transport -->
	<rect x="700" y="68" width="299" height="531" class="side" />
	<rect x="712" y="80" width="168" height="95" rx="3" class="slide" />
	<rect x="742" y="112" width="108" height="7" rx="3" class="words" />
	<rect x="756" y="128" width="80" height="7" rx="3" class="words" />
	<text x="796" y="192" class="small" font-size="9">Audience ▾</text>
	<rect x="888" y="80" width="34" height="95" rx="5" class="clearall" />
	<path d="M898 120l14 14m0-14l-14 14" class="x" />
	{#each clears as c, i (c)}
		<rect x="928" y={80 + i * 13.6} width="62" height="12" rx="2" class="clr" />
		<text x="959" y={89 + i * 13.6} class="clrt" font-size="7">{c}</text>
	{/each}
	<rect x="712" y="202" width="276" height="22" rx="5" class="item" />
	<text x="850" y="217" class="small" font-size="9">◀◀ ▶ ▶▶</text>

	<!-- show controls: audio bin, timers, messages -->
	<text x="712" y="252" class="head" font-size="11">SHOW CONTROLS</text>
	{#each ['Audio', 'Stage', 'Timers', 'Messages', 'Props', 'Macros'] as c, i (c)}
		<rect
			x={712 + (i % 3) * 94}
			y={262 + Math.floor(i / 3) * 34}
			width="86"
			height="26"
			rx="5"
			class="item"
		/>
		<text x={755 + (i % 3) * 94} y={279 + Math.floor(i / 3) * 34} class="small" font-size="10">
			{c}
		</text>
	{/each}
	{#each [0, 1, 2, 3, 4] as i (i)}
		<rect x="712" y={344 + i * 34} width="276" height="26" rx="5" class="row" />
	{/each}
</svg>

<style>
	.pro {
		display: block;
		width: 100%;
		height: 100%;
		font-family: var(--sans);
	}
	.win {
		fill: var(--hw-body);
		stroke: var(--hw-well);
		stroke-width: 2;
	}
	.bar {
		fill: var(--hw-face);
	}
	.tool {
		fill: var(--hw-key);
	}
	.tool.on {
		fill: var(--hw-white);
	}
	.glyph {
		fill: none;
		stroke: var(--hw-print);
		stroke-width: 2;
	}
	.glyph.on {
		stroke: var(--hw-ink);
	}
	.small,
	.segt,
	.clrt {
		text-anchor: middle;
		fill: var(--hw-dim);
		font-weight: var(--w-medium);
	}
	.small.onword {
		fill: var(--hw-white);
		font-weight: var(--w-bold);
	}
	.seg {
		fill: var(--hw-well);
	}
	.seg-on {
		fill: var(--hw-key);
	}
	.segt.on {
		fill: var(--hw-white);
	}
	.side,
	.bin {
		fill: var(--hw-face);
	}
	.main {
		fill: var(--hw-body);
	}
	.head {
		fill: var(--hw-dim);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
	}
	.item {
		fill: var(--hw-body);
	}
	.item.on {
		fill: var(--hw-grp-1);
	}
	.itemt {
		fill: var(--hw-print);
	}
	.itemt.on {
		fill: var(--hw-white);
		font-weight: var(--w-bold);
	}
	.slide,
	.thumb {
		fill: var(--hw-well);
	}
	.words {
		fill: var(--hw-white);
		opacity: 0.85;
	}
	.grp1 {
		fill: var(--hw-grp-1);
	}
	.grp2 {
		fill: var(--hw-grp-2);
	}
	.grp3 {
		fill: var(--hw-grp-3);
	}
	.grpt {
		fill: var(--hw-white);
		font-weight: var(--w-semi);
	}
	.live {
		fill: none;
		stroke: var(--hw-select);
		stroke-width: 3;
	}
	.clearall {
		fill: var(--hw-key);
	}
	.x {
		stroke: var(--hw-white);
		stroke-width: 3;
		stroke-linecap: round;
	}
	.clr {
		fill: var(--hw-key);
	}
	.clrt {
		fill: var(--hw-print);
	}
	.row {
		fill: var(--hw-body);
		opacity: 0.7;
	}
</style>
