// Churchfront: the church tech training service Crestview has an account with. Written in our
// own words for the Learn tab (the Library's Churchfront chip, /my/learn/library?kind=churchfront). Addresses only;
// no one's email, and nothing copied from Churchfront's own pages.
export const CHURCHFRONT = {
	home: 'https://app.churchfront.com/learn',
	signIn: 'https://app.churchfront.com/app',
	/** Courses that match our jobs, in the order we suggest them. */
	picks: [
		{
			title: 'Audio 101: The Basics of Sound and Mixing',
			href: 'https://app.churchfront.com/learn/audio-101',
			fits: 'Sound',
			why: 'Eight short videos on how sound gets from a mic to the speakers. Good before your first Sunday on the desk.'
		},
		{
			title: 'Video 101: Video Fundamentals',
			href: 'https://app.churchfront.com/learn/video-101',
			fits: 'Camera and Stream',
			why: 'Cameras, cables, switchers and screens in about fifteen minutes, with a quiz at the end.'
		},
		{
			title: 'Video 102: Video Mixing',
			href: 'https://app.churchfront.com/learn/video-102',
			fits: 'Camera',
			why: 'Cutting between cameras, graphics, and what to do when the picture breaks.'
		},
		{
			title: 'Broadcast Video 101: Intro to Church Live Streaming',
			href: 'https://app.churchfront.com/learn/the-beginners-guide-to-live-streaming-for-churches',
			fits: 'Stream',
			why: 'The long one: framing, stream sound, encoders and YouTube. Dip into the lessons our Streaming course points to.'
		},
		{
			title: 'Audio 201: Sound Reinforcement and Mixing',
			href: 'https://app.churchfront.com/learn/mixing-for-worship',
			fits: 'Sound, once you are confident',
			why: 'Fifty-plus lessons going much deeper into mixing a band. For later, not for week one.'
		}
	]
} as const;
