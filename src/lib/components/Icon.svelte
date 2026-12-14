<script lang="ts">
	// Inline stroke icons, one weight, decorative (labels always sit beside them).
	// Newer ones are path data in #lib/icon-paths.ts.
	import { EXTRA_ICONS, type ExtraIcon } from '#lib/icon-paths.js';
	type Name =
		| ExtraIcon
		| 'home'
		| 'jobs'
		| 'route'
		| 'plus'
		| 'minus'
		| 'chevron'
		| 'camera'
		| 'team'
		| 'play'
		| 'pause'
		| 'arrow-right'
		| 'arrow-left'
		| 'resume'
		| 'arrow-up'
		| 'arrow-down'
		| 'clock'
		| 'slides'
		| 'mail'
		| 'heart'
		| 'mic'
		| 'video'
		| 'live'
		| 'calendar'
		| 'list'
		| 'user'
		| 'check'
		| 'close'
		| 'book'
		| 'chart'
		| 'external'
		| 'search'
		| 'link'
		| 'print'
		| 'edit'
		| 'info'
		| 'alert'
		| 'bulb'
		| 'wrench'
		| 'menu'
		| 'more'
		| 'inbox'
		| 'bell'
		| 'medal'
		| 'music'
		| 'chat'
		| 'cross'
		| 'doc'
		| 'image'
		| 'bolt'
		| 'trophy'
		| 'clipboard'
		| 'target'
		| 'layers'
		| 'flag'
		| 'lock'
		| 'help'
		| 'palette'
		| 'smile'
		| 'pushpin';
	let { name, size = 22, stroke = 2 }: { name: Name; size?: number; stroke?: number } = $props();
	const extra = $derived((EXTRA_ICONS as Record<string, readonly string[] | undefined>)[name]);
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={stroke}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if extra}
		{#each extra as d (d)}<path {d} />{/each}
	{:else if name === 'home'}
		<path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" />
	{:else if name === 'jobs'}
		<path d="M6 4v3M6 10v10M12 4v9M12 16v4M18 4v5M18 12v8" /><path
			d="M4 8.5h4M10 14.5h4M16 10.5h4"
		/>
	{:else if name === 'route'}
		<circle cx="6" cy="19" r="2" /><circle cx="18" cy="5" r="2" /><path
			d="M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8"
		/>
	{:else if name === 'plus'}
		<circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" />
	{:else if name === 'minus'}
		<circle cx="12" cy="12" r="9" /><path d="M8 12h8" />
	{:else if name === 'chevron'}
		<path d="M9 6l6 6-6 6" />
	{:else if name === 'camera'}
		<path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
	{:else if name === 'team'}
		<circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path
			d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 0 6 1.8 6 5.5"
		/>
	{:else if name === 'medal'}
		<path d="M8 3l2.5 6M16 3l-2.5 6" /><circle cx="12" cy="15" r="6" /><path
			d="M12 12.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z"
		/>
	{:else if name === 'play'}
		<rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 9.5v5l4-2.5z" />
	{:else if name === 'pause'}
		<path d="M9 6v12M15 6v12" />
	{:else if name === 'arrow-right'}
		<path d="M5 12h14M13 6l6 6-6 6" />
	{:else if name === 'arrow-left'}
		<path d="M19 12H5M11 6l-6 6 6 6" />
	{:else if name === 'resume'}
		<path d="M7 4.5v15l12-7.5z" />
	{:else if name === 'arrow-up'}
		<path d="M12 19V5M6 11l6-6 6 6" />
	{:else if name === 'arrow-down'}
		<path d="M12 5v14M6 13l6 6 6-6" />
	{:else if name === 'clock'}
		<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
	{:else if name === 'slides'}
		<path d="M3 5h18v11H3zM8 20h8M12 16v4" />
	{:else if name === 'chart'}
		<path d="M4 20V11M10 20V4M16 20v-7M2 20h20" />
	{:else if name === 'inbox'}
		<path d="M4 5h16l1 9v5H3v-5z" /><path d="M3 14h5l1.5 2.5h5L16 14h5" />
	{:else if name === 'bell'}
		<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" />
	{:else if name === 'mail'}
		<path d="M3 6h18v12H3zM3 7l9 7 9-7" />
	{:else if name === 'heart'}
		<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
	{:else if name === 'mic'}
		<path
			d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"
		/>
	{:else if name === 'video'}
		<path d="M3 7h12v10H3zM15 10l6-3v10l-6-3" />
	{:else if name === 'live'}
		<circle cx="12" cy="12" r="2" /><path
			d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"
		/>
	{:else if name === 'calendar'}
		<rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
	{:else if name === 'list'}
		<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" />
	{:else if name === 'user'}
		<circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
	{:else if name === 'check'}
		<path d="M5.5 12.5l4 4L18.5 7.5" />
	{:else if name === 'close'}
		<path d="M6 6l12 12M18 6L6 18" />
	{:else if name === 'book'}
		<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M8 7h7" />
	{:else if name === 'external'}
		<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
	{:else if name === 'search'}
		<circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />
	{:else if name === 'link'}
		<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path
			d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"
		/>
	{:else if name === 'print'}
		<path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path
			d="M7 14h10v7H7z"
		/>
	{:else if name === 'edit'}
		<path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" />
	{:else if name === 'info'}
		<circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.01" />
	{:else if name === 'alert'}
		<path d="M12 3 2 20h20z" /><path d="M12 10v5M12 18v.01" />
	{:else if name === 'bulb'}
		<path d="M9 18h6M10 21h4" /><path
			d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"
		/>
	{:else if name === 'wrench'}
		<path d="M14.7 6.3a4 4 0 0 0-5 5L3 18l3 3 6.7-6.7a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z" />
	{:else if name === 'menu'}
		<path d="M4 6h16M4 12h16M4 18h16" />
	{:else if name === 'more'}
		<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" />
	{:else if name === 'music'}
		<path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle
			cx="16.5"
			cy="16"
			r="2.5"
		/>
	{:else if name === 'chat'}
		<path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" />
	{:else if name === 'cross'}
		<path d="M12 3v18M6 9h12" />
	{:else if name === 'doc'}
		<path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" />
	{:else if name === 'bolt'}
		<path d="M13 3L5 14h6l-1 7 8-11h-6z" />
	{:else if name === 'trophy'}
		<path
			d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3M12 13v4M8 21h8M10 17h4"
		/>
	{:else if name === 'clipboard'}
		<rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 13l2 2 4-4" />
	{:else if name === 'layers'}
		<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" />
	{:else if name === 'lock'}
		<rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
	{:else if name === 'help'}
		<circle cx="12" cy="12" r="9" /><path
			d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"
		/>
	{:else if name === 'palette'}
		<path
			d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.6-1.2.2-2.5 1.5-2.5H17a4 4 0 0 0 4-4c0-5-4-9.5-9-9.5z"
		/><path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01" stroke-width="3" />
	{:else if name === 'smile'}
		<circle cx="12" cy="12" r="9" /><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
	{:else if name === 'pushpin'}
		<path d="M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v7" />
	{/if}
</svg>
