<script lang="ts">
	// The flat drawing of the sound desk (drawn from tokens, no product picture or logo): one
	// channel strip large, two more faint, and the main fader. The public desk tour draws it
	// with numbered spots; the sound desk trainer shows it when its pictures are not there.
	// Decorative: the page around it carries the words.
</script>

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

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	.case {
		fill: var(--sf);
		stroke: var(--ln2);
	}
	.well {
		fill: var(--sf2);
		stroke: var(--ln);
	}
	.words {
		fill: var(--side-ink-strong);
		opacity: 0.75;
	}
	.btn {
		fill: var(--sf2);
		stroke: var(--ln2);
	}
	.mute {
		fill: var(--live);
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
</style>
