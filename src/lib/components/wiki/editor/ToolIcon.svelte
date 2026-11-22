<script module lang="ts">
	// Small stroke icons for the editor toolbar. Decorative: every button has its word beside it.
	export type ToolName =
		| 'heading'
		| 'heading-small'
		| 'bold'
		| 'italic'
		| 'bullets'
		| 'steps'
		| 'tip'
		| 'careful'
		| 'fix'
		| 'expand'
		| 'link'
		| 'guide'
		| 'picture'
		| 'video'
		| 'table'
		| 'undo'
		| 'redo'
		| 'note'
		| 'line'
		| 'markdown'
		| 'row'
		| 'column'
		| 'unlink';
</script>

<script lang="ts">
	let { name, size = 20 }: { name: ToolName; size?: number } = $props();

	const PATHS: Record<ToolName, string> = {
		heading: 'M6 4v16M18 4v16M6 12h12',
		'heading-small': 'M4 7v10M12 7v10M4 12h8M16 12h4M16 16h4',
		bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z',
		italic: 'M10 5h8M6 19h8M14 5l-4 14',
		bullets: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
		steps: 'M10 6h10M10 12h10M10 18h10M4 5h2v4M4 14.5c0-1.2 3-1.2 3 .3S4 17 4 18.5h3',
		tip: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
		careful: 'M12 4 3 20h18zM12 10v4M12 17h.01',
		fix: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5.6 5.6l3.2 3.2M15.2 15.2l3.2 3.2M18.4 5.6l-3.2 3.2M8.8 15.2l-3.2 3.2',
		expand: 'M4 5h16v14H4zM8 10l4 4 4-4',
		link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
		guide: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
		picture: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9h.01',
		video: 'M4 6h12v12H4zM16 10l5-3v10l-5-3',
		table: 'M4 5h16v14H4zM4 10h16M4 15h16M12 5v14',
		undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
		redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
		note: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01',
		line: 'M4 12h16',
		markdown: 'M3 6h18v12H3zM6 15V9l3 3 3-3v6M15 12l2 3 2-3M17 9v6',
		row: 'M4 5h16v14H4zM4 12h16M12 15v4M10 17h4',
		column: 'M4 5h16v14H4zM12 5v14M15 12h4M17 10v4',
		unlink:
			'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7M4 4l16 16'
	};
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={PATHS[name]} />
</svg>
