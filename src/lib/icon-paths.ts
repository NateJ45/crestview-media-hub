// More icons in the same drawn style as Icon.svelte (24px grid, round stroke, no fill), as
// path data so a new one is a line here. Icon.svelte draws these first.
export const EXTRA_ICONS = {
	// Six dots: the handle for dragging a row to a new place.
	grip: ['M9 6h.01', 'M15 6h.01', 'M9 12h.01', 'M15 12h.01', 'M9 18h.01', 'M15 18h.01'],
	// "Did this help?" on the search answer.
	'thumbs-up': [
		'M7 10v11H4.5A1.5 1.5 0 0 1 3 19.5v-8A1.5 1.5 0 0 1 4.5 10z',
		'M7 10l4-7a2 2 0 0 1 3 1.7V9h5a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 17.6 21H7'
	],
	'thumbs-down': [
		'M17 14V3h2.5A1.5 1.5 0 0 1 21 4.5v8a1.5 1.5 0 0 1-1.5 1.5z',
		'M17 14l-4 7a2 2 0 0 1-3-1.7V15H5a2 2 0 0 1-2-2.3l1.4-8A2 2 0 0 1 6.4 3H17'
	],
	// A circled minus, the pair of Icon's circled plus.
	'minus-circle': ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M8 12h8'],
	sun: [
		'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
		'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19'
	],
	megaphone: ['M4 10v4h3l9 4V6l-9 4z', 'M8 14l1.5 5h2.5l-1-4', 'M19 9.5a3.5 3.5 0 0 1 0 5'],
	hand: [
		'M8 12V5.5a1.5 1.5 0 0 1 3 0V11',
		'M11 11V4.5a1.5 1.5 0 0 1 3 0V11',
		'M14 11V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-4-2-6-6l-1-2a1.5 1.5 0 0 1 2.5-1.5L8 14v-2'
	],
	question: [
		'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z',
		'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7',
		'M12 17v.01'
	],
	phone: [
		'M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3C9.7 21 3 14.3 3 6a3 3 0 0 1 3-3z'
	],
	flag: ['M5 21V4', 'M5 4h11l-2 4 2 4H5'],
	smartphone: [
		'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z',
		'M11 18h2'
	],
	// The iPhone's Share button and its "Add to Home Screen" mark, for the install steps.
	'share-up': ['M12 15V3', 'M8 7l4-4 4 4', 'M8 10H6v11h12V10h-2'],
	'add-square': [
		'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
		'M12 8v8M8 12h8'
	],
	'user-plus': [
		'M10 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
		'M3 21c0-4 3-7 7-7s7 3 7 7',
		'M19 7v6M16 10h6'
	],
	'user-check': [
		'M10 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
		'M3 21c0-4 3-7 7-7s7 3 7 7',
		'M16 11l2 2 4-4'
	],
	'user-x': [
		'M10 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
		'M3 21c0-4 3-7 7-7s7 3 7 7',
		'M17 8l5 5M22 8l-5 5'
	],
	archive: ['M3 4h18v4H3z', 'M5 8v12h14V8', 'M10 12h4'],
	globe: [
		'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z',
		'M3 12h18',
		'M12 3c3 3 3 15 0 18c-3-3-3-15 0-18z'
	],
	minus: ['M5 12h14'],
	// Status glyphs (ui/StatusChip): an outline circle, a half-filled one and a filled dot.
	circle: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z'],
	// "Not yet": a broken ring, so it never reads as an empty radio button.
	'circle-dashed': [
		'M8.56 3.69a9 9 0 0 0-2.92 1.95',
		'M3.69 8.56a9 9 0 0 0-.69 3.44',
		'M3.69 15.44a9 9 0 0 0 1.95 2.92',
		'M8.56 20.31a9 9 0 0 0 3.44.69',
		'M15.44 20.31a9 9 0 0 0 2.92-1.95',
		'M20.31 15.44a9 9 0 0 0 .69-3.44',
		'M20.31 8.56a9 9 0 0 0-1.95-2.92',
		'M15.44 3.69a9 9 0 0 0-3.44-.69'
	],
	'circle-half': [
		'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z',
		'M12 3v18',
		'M12 5a7 7 0 0 1 0 14',
		'M12 8a4 4 0 0 1 0 8',
		'M12 11a1 1 0 0 1 0 2'
	],
	dot: ['M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z', 'M12 11a1 1 0 1 0 0 2a1 1 0 0 0 0-2z'],
	sync: ['M4 11a8 8 0 0 1 14-5l2 2', 'M20 3v5h-5', 'M20 13a8 8 0 0 1-14 5l-2-2', 'M4 21v-5h5'],
	shield: ['M12 3l8 3v5c0 5-3.5 8.5-8 10c-4.5-1.5-8-5-8-10V6z', 'M9 12l2 2 4-4'],
	sliders: [
		'M4 7h9M17 7h3M4 17h3M11 17h9',
		'M15 5a2 2 0 1 0 0 4a2 2 0 0 0 0-4z',
		'M9 15a2 2 0 1 0 0 4a2 2 0 0 0 0-4z'
	],
	history: ['M4 12a8 8 0 1 0 2.5-5.8L4 8.5', 'M4 4v4.5h4.5', 'M12 8v4l3 2'],
	key: ['M8 11a4 4 0 1 0 0 8a4 4 0 0 0 0-8z', 'M11 12l9-9M16 7l3 3M14 9l2 2'],
	image: ['M3 5h18v14H3z', 'M8.5 9a1 1 0 1 0 .01 0', 'M3 17l5-5 4 4 3-3 6 6'],
	note: ['M5 3h10l4 4v14H5z', 'M15 3v4h4', 'M8 12h8M8 16h6'],
	target: [
		'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z',
		'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
		'M12 12v.01'
	],
	// Order of service items (`itemIcon` in #lib/cue-grid.ts): the faded picture on a cue tile.
	cup: ['M7 3h10v3a5 5 0 0 1-10 0z', 'M12 11v9', 'M8 21h8'],
	pray: ['M12 3c-2 2-3 5-3 9v4l-4 3v2h7z', 'M12 3c2 2 3 5 3 9v4l4 3v2h-7'],
	drop: ['M12 3s-6 6.5-6 11a6 6 0 0 0 12 0c0-4.5-6-11-6-11z'],
	gift: [
		'M4 8h16v4H4z',
		'M5 12h14v9H5z',
		'M12 8v13',
		'M12 8C11 5 7 4 7 6.5S10 8 12 8s5-1 5-1.5S13 5 12 8'
	],
	screen: ['M3 4h18v12H3z', 'M8 20h8M12 16v4', 'M10 7.5v5l4-2.5z'],
	lectern: ['M4 5l16 2-2 4H6z', 'M12 11v9', 'M8 20h8'],
	// A map pin: "Where" on the public Sunday step.
	pin: [
		'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z',
		'M12 7.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z'
	],
	// Chat (2026-12-05): a room's glyph, the person's settings, start a thread, copy the words.
	hash: ['M5 9h15', 'M4 15h15', 'M10 3L8 21', 'M16 3l-2 18'],
	cog: [
		'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z',
		'M19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7 7 0 0 1-1.7 1l-.3 2h-4l-.3-2a7 7 0 0 1-1.7-1l-1.9.7-2-3.4 1.6-1.2a7 7 0 0 1 0-3L3 9.3l2-3.4 1.9.7a7 7 0 0 1 1.7-1l.3-2h4l.3 2a7 7 0 0 1 1.7 1l1.9-.7 2 3.4-1.6 1.2a7 7 0 0 1 0 3z'
	],
	thread: ['M4 5h12v8H9l-3 3v-3H4z', 'M18 9h2v8h-2v3l-3-3h-4v-2'],
	copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
	// Creative tools (2026-12-05): take a file, a type specimen.
	download: ['M12 4v11', 'M7 11l5 5 5-5', 'M5 20h14'],
	type: ['M5 7V5h14v2', 'M12 5v14', 'M9 19h6'],
	// The booth map: fit the whole picture (beside minus and Icon's plus).
	fit: ['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5'],
	// Voice rooms (2026-12-05): muted mic, listening and not listening, leave the call.
	'mic-off': [
		'M15 10V6a3 3 0 0 0-5.7-1.3',
		'M9 9v2a3 3 0 0 0 5 2.2',
		'M6 11a6 6 0 0 0 9.6 4.8M18 11a6 6 0 0 1-.4 2.1',
		'M12 17v4M9 21h6',
		'M3 3l18 18'
	],
	waveform: ['M3 10v4', 'M7 7v10', 'M11 4v16', 'M15 8v8', 'M19 10v4'],
	headphones: [
		'M4 15v-3a8 8 0 0 1 16 0v3',
		'M4 15h3v6H5a1 1 0 0 1-1-1z',
		'M20 15h-3v6h2a1 1 0 0 0 1-1z'
	],
	'headphones-off': [
		'M4 15v-3a8 8 0 0 1 12.5-6.6M20 12v3',
		'M4 15h3v6H5a1 1 0 0 1-1-1z',
		'M20 15h-3v6h2a1 1 0 0 0 1-1z',
		'M3 3l18 18'
	],
	'phone-off': [
		'M5 15.5c-1-1-1-2.5 0-3.4C7 10 9.5 9 12 9s5 1 7 3.1c1 .9 1 2.4 0 3.4l-1.4 1.2a1 1 0 0 1-1.3 0L15 15.5v-2.3a9 9 0 0 0-6 0v2.3l-1.3 1.2a1 1 0 0 1-1.3 0z'
	],
	// Chat settings, the message bar and the picker (build A1).
	eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z'],
	// Chat rail (2026-12-12): a bell with a stroke through it, for a room the person muted.
	'bell-off': [
		'M8.7 4.5A6 6 0 0 1 18 11v4',
		'M6 17V11a6 6 0 0 1 .3-1.8',
		'M4.5 19H19.5L18 17',
		'M10 21h4',
		'M3 3l18 18'
	],
	'eye-off': [
		'M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.4 3.3',
		'M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6',
		'M9.9 9.9a3 3 0 0 0 4.2 4.2',
		'M3 3l18 18'
	],
	keyboard: [
		'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
		'M7 9h.01M11 9h.01M15 9h.01M7 12.5h.01M11 12.5h.01M15 12.5h.01M17 9h.01M8 16h8'
	],
	accessibility: [
		'M12 3a2 2 0 1 0 0 4a2 2 0 0 0 0-4z',
		'M4 9l8 1.5L20 9',
		'M12 10.5V15l-3 6M12 15l3 6'
	],
	star: ['M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z'],
	gauge: ['M4 17a8 8 0 1 1 16 0', 'M12 17l4-5', 'M12 17h.01'],
	quote: ['M6 11h4v6H4v-4a6 6 0 0 1 4-5.7', 'M16 11h4v6h-6v-4a6 6 0 0 1 4-5.7'],
	reply: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 6 6v4'],
	poll: ['M5 20V10M12 20V4M19 20v-7'],
	paperclip: [
		'M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1L13 4.4a3.3 3.3 0 0 1 4.7 4.7l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4L14.6 7'
	],
	grid: ['M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],
	stop: ['M7 7h10v10H7z'],
	trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13']
} as const satisfies Record<string, readonly string[]>;

export type ExtraIcon = keyof typeof EXTRA_ICONS;
