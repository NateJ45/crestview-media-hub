// Written by scripts/render-share-cards.mjs: do not edit. Served path and content hash of
// each share card (a changed picture gets a new URL, so chat apps fetch it again).
export const SHARE_FILES: Record<string, string> = {
	home: '/share/home.jpg?v=e787313000',
	watch: '/share/watch.jpg?v=db80a9bd8f',
	learn: '/share/learn.jpg?v=75d74cc88f',
	try: '/share/try.jpg?v=a796d15d53',
	creative: '/share/creative.jpg?v=0bd0b9fda8',
	'creative-plain': '/share/creative-plain.jpg?v=3a765393ab',
	'sing-play': '/share/sing-play.jpg?v=d1204851cf',
	'sign-in': '/share/sign-in.png?v=204883dab5',
	sundays: '/share/sundays.png?v=9f5702b22f',
	'this-sunday': '/share/this-sunday.png?v=273ee5adf6',
	rota: '/share/rota.png?v=2d2e1f5b91',
	academy: '/share/academy.png?v=7fde71c80c',
	guides: '/share/guides.png?v=3d4d62af95',
	team: '/share/team.png?v=40ad8815e9',
	shoots: '/share/shoots.png?v=d2cefba144',
	gear: '/share/gear.png?v=9876c9ed0e',
	live: '/share/live.png?v=6e2062a193',
	worship: '/share/worship.png?v=9c9af78e9b',
	'admin-today': '/share/admin-today.png?v=ad2339538d',
	'admin-schedule': '/share/admin-schedule.png?v=68e0566f78',
	'admin-people': '/share/admin-people.png?v=9821cb922f',
	'admin-academy': '/share/admin-academy.png?v=949efb843b',
	'admin-content': '/share/admin-content.png?v=5e0d9aaa3b',
	'admin-insights': '/share/admin-insights.png?v=34fcf67c4d',
	'admin-setup': '/share/admin-setup.png?v=94e358662d'
};
