// The built-in glossary (docs/REFERENCE.md "Glossary"): generic AV, video, streaming, lighting and photo
// words in our own plain words. Readers get the published list at /admin/content/terms over
// this one; this is only the default. Public repo: no gear models, brand names, real guide
// text, names or booth details. Each word (term or other spelling) may belong to one term
// only, and common English words stay out of the other spellings, because the reader marks
// the first use of every listed word in a guide.
//
// [id, word, other ways to write it, what it means, more about it]
export type TermRow = [string, string, string, string, string?];

export const GLOSSARY_ROWS: TermRow[] = [
	// ---------- sound ----------
	[
		'gain',
		'Gain',
		'',
		'How much a channel boosts the signal coming in, before the fader.',
		'Set gain first so a voice is strong but never touches the red. Then use the fader for how loud it is in the room.'
	],
	[
		'gain-staging',
		'Gain staging',
		'gain structure',
		'Setting the level right at each step of the signal path so nothing is too quiet or too hot.'
	],
	['fader', 'Fader', 'faders', 'The slider on a desk channel that sets how loud it is in the mix.'],
	[
		'feedback',
		'Feedback',
		'',
		'The loud squeal when a microphone picks up its own sound from a speaker.',
		'Pull the fader of the mic that is squealing down first, then find out why. Moving the mic away from the speaker usually fixes it.'
	],
	[
		'ring-out',
		'Ring out',
		'ringing out, rung out',
		'Finding the pitches that feed back first and turning them down with EQ before people arrive.'
	],
	['mute-group', 'Mute group', 'mute groups', 'One button that mutes a set of channels together.'],
	[
		'dca',
		'DCA',
		'DCAs',
		'One fader that turns a group of channels up or down together, without mixing them into one.'
	],
	['mute', 'Mute', 'muted, unmute', 'Silences a channel without moving its fader.'],
	[
		'mixing-desk',
		'Mixing desk',
		'sound desk, mixing console, sound board, soundboard, audio mixer',
		'The desk where every mic and instrument comes in and is balanced into the mixes.'
	],
	[
		'mix',
		'Mix',
		'mixes',
		'The blend of every sound, each at its own level, sent to one place such as the room or the stream.'
	],
	[
		'main-mix',
		'Main mix',
		'mains, main bus, main LR',
		'What the room hears through the main speakers.'
	],
	[
		'monitor-mix',
		'Monitor mix',
		'monitor mixes, foldback',
		'What a singer or player hears on stage, made separately from the room mix.'
	],
	[
		'stream-mix',
		'Stream mix',
		'broadcast mix, stream audio',
		'The mix sent to the livestream, often different from the room mix.',
		'The room already hears the drums and the band acoustically, so the room mix can be light on them. The stream hears only what the desk sends, so it usually needs more of everything.'
	],
	[
		'aux',
		'Aux',
		'auxes, aux send, aux sends, aux mix',
		'An extra mix from the desk, separate from the main mix, often for a monitor or the stream.'
	],
	[
		'mix-bus',
		'Mix bus',
		'mix buses, buses, busses',
		'A path inside the desk where several channels are added together before going somewhere.'
	],
	[
		'channel-strip',
		'Channel strip',
		'channel strips, input channel, input channels',
		'One column of controls on the desk for one input: gain, EQ, mute and fader.'
	],
	[
		'input-list',
		'Input list',
		'input lists, channel list',
		'A list of what is plugged into each channel, for example channel 1 is the pulpit mic.'
	],
	[
		'patch',
		'Patch',
		'patching, patched',
		'Choosing which input feeds which channel, or which mix goes to which output.'
	],
	['routing', 'Routing', '', 'Where each sound is sent inside the desk and where it comes out.'],
	[
		'signal-flow',
		'Signal flow',
		'signal chain, signal path',
		'The path a sound takes from the mic, through the desk, to the speakers or the stream.',
		'When something is silent, follow the signal flow from the start: is the mic on, is the cable in, is the channel unmuted, is the fader up, is the mix going to the right output?'
	],
	[
		'stage-box',
		'Stage box',
		'stagebox, stage boxes, snake, digital snake',
		'The box on stage where the mic cables plug in, sending everything to the desk down one cable.'
	],
	[
		'eq',
		'EQ',
		'equaliser, equalizer, equalisation, equalization, EQs',
		'Turning certain pitches up or down, like bass or treble, to make a sound clearer.',
		'Cut before you boost: taking away a muddy or harsh band usually sounds better than adding more of something else.'
	],
	[
		'high-pass-filter',
		'High-pass filter',
		'high pass filter, HPF, low cut, low-cut',
		'Cuts the low rumble below a set point so only the higher sounds pass.',
		'Turn it on for voices and most instruments. Leave it low or off for the kick drum and the bass.'
	],
	[
		'compressor',
		'Compressor',
		'compressors, compression',
		'Evens out a sound by turning down its loudest moments automatically.'
	],
	['limiter', 'Limiter', 'limiters', 'A hard ceiling that stops a signal going above a set level.'],
	[
		'noise-gate',
		'Noise gate',
		'noise gates',
		'Mutes a channel automatically when it goes quiet, so it does not pick up other sounds.'
	],
	[
		'de-esser',
		'De-esser',
		'de-essers, de-essing',
		'Turns down harsh S sounds in a voice without dulling the rest.'
	],
	['reverb', 'Reverb', '', 'An effect that adds the sense of a room or hall to a sound.'],
	[
		'fx',
		'FX',
		'FX return, FX returns, effects return, effects rack',
		'The effects in a desk, such as reverb and delay, and the channels that bring them back into the mix.'
	],
	[
		'pfl',
		'PFL',
		'AFL, solo button',
		'Listen to one channel on your headphones without changing what the room hears.',
		'PFL is "pre-fader listen": you hear the channel whatever its fader says. AFL is "after-fader listen": you hear it at its fader level.'
	],
	[
		'talkback',
		'Talkback',
		'talk back',
		'A mic at the desk that lets the sound person speak into the monitors or headsets without the room hearing.'
	],
	[
		'scene',
		'Scene',
		'scenes, snapshot, snapshots',
		'A saved setup you can call back in one press: the desk settings, or a layout in streaming software.'
	],
	[
		'show-file',
		'Show file',
		'show files',
		'The whole desk setup saved as one file, holding all its scenes.'
	],
	[
		'meter',
		'Meter',
		'meters, metering, level meter',
		'The light bar that shows how strong a signal is.'
	],
	[
		'clipping',
		'Clipping',
		'clipped',
		'Distortion when a signal is too strong; the meter hits the red.',
		'Turn the gain down, not the fader: the fader comes after the point where it clips.'
	],
	[
		'headroom',
		'Headroom',
		'',
		'Spare space. In sound, room above the level before it clips. In a camera shot, space above a head.'
	],
	[
		'db',
		'dB',
		'decibel, decibels',
		'The unit for how loud a sound is, or how much a level changes.'
	],
	[
		'spl',
		'SPL',
		'sound pressure level',
		'How loud a sound is in the room, measured in dB with a meter or a phone app.'
	],
	[
		'unity-gain',
		'Unity gain',
		'',
		'The 0 dB mark on a fader, where it neither boosts nor cuts the signal.'
	],
	['stereo', 'Stereo', '', 'Two channels, left and right, so sounds can sit across a space.'],
	['mono', 'Mono', '', 'One channel: every speaker plays the same sound.'],
	[
		'pan',
		'Pan',
		'panning, panned',
		'On a desk, where a sound sits between left and right. On a camera, turning it left or right.'
	],
	[
		'line-level',
		'Line level',
		'line-level, line input',
		'The strong signal from a keyboard, laptop or player, much stronger than a mic.'
	],
	[
		'mic-level',
		'Mic level',
		'mic-level, mic input',
		'The very weak signal straight from a microphone, which needs gain at the desk.'
	],
	[
		'phantom-power',
		'Phantom power',
		'48V, +48V, phantom',
		'Power the desk sends down a mic cable to run condenser mics and some DI boxes.',
		'Pull the fader down before switching it on or off, or you may hear a loud pop.'
	],
	[
		'dynamic-mic',
		'Dynamic mic',
		'dynamic mics, dynamic microphone',
		'A tough mic that needs no power and handles loud sounds; most handheld vocal mics are this kind.'
	],
	[
		'condenser-mic',
		'Condenser mic',
		'condenser mics, condenser microphone, condenser',
		'A sensitive mic that picks up fine detail and needs phantom power.'
	],
	[
		'handheld-mic',
		'Handheld mic',
		'handheld mics, handheld',
		'A mic held in the hand, wired or wireless.'
	],
	[
		'headset-mic',
		'Headset mic',
		'headset mics, headworn mic, headset microphone',
		'A small mic on a frame over the ear, its tip near the corner of the mouth.'
	],
	[
		'lapel-mic',
		'Lapel mic',
		'lapel mics, lavalier, lavalier mic, lav mic',
		'A tiny mic clipped to clothing near the chest.',
		'Clip it about a hand-width below the chin, on the side the person turns toward most.'
	],
	[
		'wireless-mic',
		'Wireless mic',
		'wireless mics, radio mic, radio mics',
		'A mic that sends its sound by radio to a receiver instead of down a cable.'
	],
	[
		'bodypack',
		'Bodypack',
		'body pack, bodypacks, beltpack',
		'The small radio transmitter a headset or lapel mic plugs into, worn on a belt or in a pocket.'
	],
	['rf', 'RF', 'radio frequency', 'The radio signal a wireless mic uses to reach its receiver.'],
	[
		'dropout',
		'Dropout',
		'dropouts, RF dropout',
		'When a wireless mic cuts out for a moment because its radio signal is lost.',
		'Check the battery first, then the distance and anything blocking the line between the pack and the receiver aerials.'
	],
	[
		'polar-pattern',
		'Polar pattern',
		'pickup pattern, cardioid, supercardioid, omnidirectional',
		'Which directions a mic hears from. A cardioid mic hears the front and ignores the back.'
	],
	[
		'proximity-effect',
		'Proximity effect',
		'',
		'A voice gets more bass the closer it is to the mic.'
	],
	[
		'plosive',
		'Plosive',
		'plosives, p-pops, popping Ps',
		'The thump when a P or B sound hits the mic.'
	],
	['sibilance', 'Sibilance', 'sibilant', 'Harsh, hissy S and T sounds in a voice.'],
	[
		'bleed',
		'Bleed',
		'mic bleed, spill',
		'Sound from other sources leaking into a mic meant for something else.'
	],
	[
		'room-mic',
		'Room mic',
		'room mics, audience mic, audience mics, ambient mic',
		'A mic that picks up the room and the congregation singing, mostly for the stream or a recording.'
	],
	[
		'di-box',
		'DI box',
		'DI, DIs, DI boxes, direct box',
		'Turns a keyboard, guitar or laptop output into a mic-style signal the desk can take on a long cable.'
	],
	[
		'xlr',
		'XLR',
		'XLR cable, XLR cables, XLRs',
		'The round three-pin connector used for mics and most pro audio cables.'
	],
	[
		'trs',
		'TRS',
		'TRS jack, TRS cable',
		'A jack plug with two black bands; it carries stereo or one balanced signal.'
	],
	[
		'ts',
		'TS',
		'TS jack, TS cable',
		'A jack plug with one black band; it carries one unbalanced signal, like a guitar cable.'
	],
	[
		'quarter-inch',
		'Quarter-inch jack',
		'quarter-inch, 1/4 inch, jack lead, jack leads',
		'The large jack plug used on instruments, headphones and many speakers.'
	],
	[
		'balanced-cable',
		'Balanced cable',
		'balanced signal, balanced cables, unbalanced cable',
		'A cable that carries the signal twice so noise picked up along the way cancels out.',
		'Balanced cables (XLR, TRS) are fine over long runs. Unbalanced ones (TS) pick up hum, so keep them short.'
	],
	[
		'ground-hum',
		'Ground hum',
		'ground loop, ground loops, mains hum',
		'A low steady buzz, usually from two pieces of gear powered from different sockets.'
	],
	[
		'sound-check',
		'Sound check',
		'soundcheck, line check, mic check',
		'Checking every mic and instrument before the service, one at a time, and setting gain.'
	],
	[
		'virtual-soundcheck',
		'Virtual soundcheck',
		'virtual sound check',
		'Playing a recording of last week back through the desk to practise the mix with no band there.'
	],
	[
		'multitrack',
		'Multitrack recording',
		'multitrack, multitracks, multitrack recordings',
		'Recording every channel on its own track, so the mix can be redone later.'
	],
	[
		'click-track',
		'Click track',
		'click tracks, metronome track',
		'A steady beat played only to the band in their ears to keep everyone in time.'
	],
	['backing-track', 'Backing track', 'backing tracks', 'Recorded music the band plays along with.'],
	[
		'walk-in-music',
		'Walk-in music',
		'walk in music, walk-out music, walkout music',
		'Music played as people arrive or leave.'
	],
	[
		'front-of-house',
		'Front of house',
		'FOH',
		'The main mix for the room, and the desk position where it is made.'
	],
	[
		'wedge',
		'Wedge',
		'wedges, floor monitor, floor monitors',
		'A speaker on the floor pointed back at a person on stage so they can hear themselves.'
	],
	[
		'in-ear-monitors',
		'In-ear monitors',
		'in-ear monitor, IEM, IEMs, in-ears',
		"Earpieces that play a personal monitor mix straight into a performer's ears."
	],
	[
		'pa',
		'PA',
		'PA system, public address',
		'The speakers and amplifiers that carry sound to the room.'
	],
	['amp', 'Amp', 'amps, amplifier, amplifiers', 'Makes a signal strong enough to drive a speaker.'],
	['subwoofer', 'Subwoofer', 'subwoofers', 'A speaker made only for the lowest bass notes.'],
	[
		'assistive-listening',
		'Assistive listening',
		'hearing loop, induction loop, hearing aid loop',
		'A system that sends the service sound straight to hearing aids or a receiver.'
	],

	// ---------- video and cameras ----------
	[
		'switcher',
		'Switcher',
		'switchers, vision mixer, video switcher, video mixer',
		'The box or app that chooses which camera or picture goes live.'
	],
	[
		'program-feed',
		'Program feed',
		'program out, program output, PGM',
		'The picture that is live: what the stream and screens show right now.'
	],
	[
		'preview-feed',
		'Preview feed',
		'PVW, preview output, preview monitor',
		'The next picture, lined up and checked before it goes live.'
	],
	[
		'multiview',
		'Multiview',
		'multiviewer',
		'One screen split into boxes showing every camera, plus preview and program.'
	],
	[
		'dissolve',
		'Dissolve',
		'dissolves, crossfade, mix transition',
		'A transition where one picture fades into the next.'
	],
	[
		'fade-to-black',
		'Fade to black',
		'FTB, go to black',
		'Fading the whole live picture to black, for example at the end of a stream.'
	],
	[
		'tally-light',
		'Tally light',
		'tally, tally lights',
		'A red light on a camera that shows it is live right now.'
	],
	[
		'ptz-camera',
		'PTZ camera',
		'PTZ, PTZ cameras',
		'A camera moved by remote control: pan, tilt and zoom.'
	],
	[
		'preset',
		'Preset',
		'presets',
		'A saved position or setting you call back with one press, like a camera shot or a lighting look.'
	],
	['tilt', 'Tilt', 'tilting', 'Pointing a camera up or down.'],
	[
		'camera-operator',
		'Camera operator',
		'camera operators, camera op, camera ops',
		'The person framing and moving a camera during the service.'
	],
	[
		'lead-room',
		'Lead room',
		'look room, nose room',
		'Space left in the frame on the side a person is facing.'
	],
	[
		'rule-of-thirds',
		'Rule of thirds',
		'',
		'Placing eyes and key things on lines a third of the way across or down the frame.'
	],
	['wide-shot', 'Wide shot', 'wide shots', 'A shot showing the whole stage or room.'],
	[
		'medium-shot',
		'Medium shot',
		'medium shots, mid shot, mid shots',
		'A shot of a person from about the waist up.'
	],
	['close-up', 'Close-up', 'close up, close-ups, close ups', 'A tight shot of a face or a detail.'],
	['two-shot', 'Two-shot', 'two shot, two-shots', 'A shot framing two people together.'],
	[
		'cutaway',
		'Cutaway',
		'cutaways, cutaway shot',
		'A short shot of something else, like hands on keys or the congregation, between main shots.'
	],
	[
		'aperture',
		'Aperture',
		'iris, f-stop, f-stops, f-number',
		'The opening in the lens that lets light in. A lower f-number means a wider opening and more light.'
	],
	[
		'shutter-speed',
		'Shutter speed',
		'shutter speeds',
		'How long each frame or photo lets in light. Faster freezes movement; slower blurs it.'
	],
	[
		'iso',
		'ISO',
		'',
		'How sensitive the camera is to light. Higher ISO brightens the picture but adds grain.'
	],
	[
		'exposure',
		'Exposure',
		'overexposed, underexposed',
		'How bright a picture is, set by aperture, shutter speed and ISO together.'
	],
	[
		'white-balance',
		'White balance',
		'WB',
		"Setting a camera so white looks white under the room's light, not orange or blue.",
		'Set it the same on every camera, or the picture changes colour each time you switch.'
	],
	[
		'colour-temperature',
		'Colour temperature',
		'color temperature, kelvin',
		'How warm (orange) or cool (blue) a light is, measured in kelvin.'
	],
	['autofocus', 'Autofocus', 'AF', 'The camera finding focus by itself.'],
	[
		'depth-of-field',
		'Depth of field',
		'DOF, shallow depth of field',
		'How much of the picture, front to back, is sharp at once.'
	],
	['bokeh', 'Bokeh', '', 'The soft blur behind a sharp subject.'],
	[
		'frame-rate',
		'Frame rate',
		'frame rates, fps, frames per second',
		'How many pictures a second make up the video, such as 30 or 60.'
	],
	[
		'1080p',
		'1080p',
		'Full HD, 1080i',
		'Video 1920 pixels wide and 1080 tall, the usual size for a stream.'
	],
	['4k', '4K', 'UHD', 'Video about 3840 pixels wide: four times the detail of 1080p.'],
	[
		'aspect-ratio',
		'Aspect ratio',
		'16:9, 4:3, widescreen',
		'The shape of a picture, width against height. Most screens are 16:9.'
	],
	[
		'hdmi',
		'HDMI',
		'HDMI cable, HDMI cables',
		'The common video cable for screens, laptops and small cameras. Best kept short.'
	],
	[
		'sdi',
		'SDI',
		'SDI cable, SDI cables, 3G-SDI, 12G-SDI',
		'A pro video cable with a locking twist connector that runs much further than HDMI.'
	],
	[
		'ndi',
		'NDI',
		'',
		'A way to send video between devices over the computer network instead of a video cable.'
	],
	[
		'capture-card',
		'Capture card',
		'capture cards, capture device',
		'A device that brings a camera or switcher picture into a computer.'
	],
	[
		'lower-third',
		'Lower third',
		'lower thirds',
		'Words shown across the bottom of the screen, like a name or a song title.'
	],
	[
		'chroma-key',
		'Chroma key',
		'green screen, chroma keying',
		'Removing one colour, usually green, so another picture shows through.'
	],
	[
		'luma-key',
		'Luma key',
		'luma keying',
		'Removing the darkest (or brightest) parts of a picture so another shows through.'
	],
	[
		'downstream-key',
		'Downstream key',
		'DSK, downstream keyer',
		'A layer on top of the final picture, used for logos and lower thirds.'
	],
	[
		'picture-in-picture',
		'Picture-in-picture',
		'picture in picture, PiP',
		'A small picture shown inside a corner of the main one.'
	],
	['clean-feed', 'Clean feed', 'clean output', 'A video output with no graphics or words on top.'],
	[
		'confidence-monitor',
		'Confidence monitor',
		'confidence monitors, stage display, stage screen',
		'A screen facing the stage so the people leading can see the words or notes.'
	],
	[
		'keystone',
		'Keystone',
		'keystone correction',
		'Squaring up a projected picture that looks wider at the top or bottom.'
	],
	[
		'mirroring',
		'Mirroring',
		'mirror display, mirrored display, duplicate display',
		'Two screens showing exactly the same picture.'
	],
	[
		'extended-display',
		'Extended display',
		'extend display, extended desktop',
		'A second screen that shows its own content, like the output screen of a slide app.'
	],
	[
		'gimbal',
		'Gimbal',
		'gimbals',
		'A motorised handle that keeps a handheld camera steady while you move.'
	],
	[
		'countdown',
		'Countdown',
		'countdown timer, countdowns',
		'A timer on screen counting down to the start of the service.'
	],

	// ---------- streaming ----------
	[
		'livestream',
		'Livestream',
		'live stream, livestreams, live streams',
		'Sending the service out on the internet as it happens.'
	],
	[
		'encoder',
		'Encoder',
		'encoders, encoding',
		'The software or box that turns the picture and sound into a stream the internet can carry.'
	],
	[
		'bitrate',
		'Bitrate',
		'bit rate, kbps, Mbps',
		'How much data a second the stream uses. Higher looks better but needs a faster connection.'
	],
	[
		'stream-key',
		'Stream key',
		'stream keys',
		'A private code that tells the streaming site the stream is yours. Never share it.'
	],
	[
		'rtmp',
		'RTMP',
		'RTMP URL, server URL',
		'The common way an encoder sends a stream to a streaming site.'
	],
	[
		'latency',
		'Latency',
		'',
		'The delay between something happening and viewers seeing or hearing it.'
	],
	[
		'buffering',
		'Buffering',
		'buffers',
		"When a viewer's video pauses to load because data is arriving too slowly."
	],
	[
		'upload-speed',
		'Upload speed',
		'upload bandwidth',
		'How fast the church internet can send data out. The stream needs a steady share of it.'
	],
	[
		'dropped-frames',
		'Dropped frames',
		'dropped frame, frame drops',
		'Frames the encoder could not send in time, which makes the stream stutter.'
	],
	[
		'lip-sync',
		'Lip sync',
		'AV sync, audio sync, out of sync',
		'Sound and picture lining up, so words match lips.'
	],
	[
		'simulcast',
		'Simulcast',
		'multistream, multistreaming',
		'Sending one stream to several sites at once.'
	],
	['thumbnail', 'Thumbnail', 'thumbnails', 'The still picture people see before they press play.'],
	[
		'replay',
		'Replay',
		'replays, VOD, on demand, on-demand',
		'The recording people can watch after the stream ends.'
	],
	[
		'closed-captions',
		'Closed captions',
		'subtitles, live captions',
		'Words on screen showing what is said, for people who cannot hear it.'
	],
	[
		'ccli',
		'CCLI',
		'CCLI number, streaming licence, streaming license',
		'The licence that lets a church show song words and stream songs. Its number goes on lyric slides.'
	],

	// ---------- slides and lyrics ----------
	[
		'song-arrangement',
		'Song arrangement',
		'arrangement, arrangements',
		"The order of a song's parts for this week, such as verse, chorus, verse, bridge."
	],
	[
		'logo-screen',
		'Logo screen',
		'logo slide, logo slides',
		'The slide with the church logo shown between parts of the service.'
	],
	[
		'announcement-loop',
		'Announcement loop',
		'announcement slides, pre-service loop',
		'Slides that repeat by themselves before the service.'
	],
	[
		'motion-background',
		'Motion background',
		'motion backgrounds, moving background',
		'A slowly moving video behind the words on a slide.'
	],
	[
		'scripture-slide',
		'Scripture slide',
		'scripture slides, Bible slide, Bible slides',
		'A slide showing the Bible reading.'
	],
	[
		'blank-screen',
		'Blank screen',
		'blank slide, clear screen',
		'Nothing on screen, for moments like prayer when words would distract.'
	],

	// ---------- lighting ----------
	[
		'lighting-desk',
		'Lighting desk',
		'lighting console, light desk',
		'The desk that controls the stage and room lights.'
	],
	[
		'dmx',
		'DMX',
		'DMX cable, DMX address',
		'The control signal a lighting desk sends to each light.'
	],
	[
		'fixture',
		'Fixture',
		'fixtures, light fixture, lighting fixture',
		'One light, as the lighting desk sees it.'
	],
	['dimmer', 'Dimmer', 'dimmers', 'Controls how bright a light is.'],
	[
		'house-lights',
		'House lights',
		'houselights, house light',
		'The lights over the congregation, as opposed to the stage.'
	],
	['stage-wash', 'Stage wash', 'wash light, wash lights', 'Even light across the whole stage.'],
	[
		'follow-spot',
		'Follow spot',
		'follow spots, spotlight, spotlights',
		'A narrow beam lighting one person.'
	],
	[
		'three-point-lighting',
		'Three-point lighting',
		'three point lighting',
		'Lighting a person with a key light, a fill light and a backlight.'
	],
	['key-light', 'Key light', 'key lights', 'The main, brightest light on a person.'],
	[
		'fill-light',
		'Fill light',
		'fill lights',
		'A softer light that fills in the shadows the key light makes.'
	],
	[
		'backlight',
		'Backlight',
		'back light, backlights, rim light',
		'A light behind a person that separates them from the background.'
	],
	[
		'cue',
		'Cue',
		'cues',
		'The moment something should happen, like a slide change or a mic coming up, and the signal to do it.'
	],
	[
		'cue-stack',
		'Cue stack',
		'cue list, cue lists',
		"A lighting desk's cues in order, run one after another with Go."
	],
	[
		'fade-time',
		'Fade time',
		'fade times',
		'How long a light or sound takes to change from one level to the next.'
	],
	['haze', 'Haze', 'hazer, hazers', 'A fine mist that makes light beams visible.'],
	['gel', 'Gel', 'gels', 'A coloured film placed in front of a light.'],

	// ---------- photo ----------
	[
		'raw-file',
		'RAW file',
		'RAW files, shooting RAW',
		'A photo file holding everything the sensor saw, so it can be fixed more in editing.'
	],
	[
		'jpeg',
		'JPEG',
		'JPG, JPEGs, JPGs',
		'The common photo file: small and ready to share, with less room for edits.'
	],
	[
		'burst-mode',
		'Burst mode',
		'burst shooting',
		'Taking many photos a second while the button is held.'
	],
	[
		'silent-shutter',
		'Silent shutter',
		'electronic shutter',
		'A camera setting that takes photos without a click, for quiet moments in the service.'
	],
	[
		'candid',
		'Candid',
		'candids, candid shot, candid shots',
		'A natural photo of people who are not posing.'
	],
	[
		'photo-release',
		'Photo release',
		'photo releases, release form, model release',
		'Written permission to use a photo of someone. The hub shows a photo publicly only with one.'
	],
	[
		'shot-list',
		'Shot list',
		'shot lists',
		'The list of photos or clips wanted from a service or event.'
	],
	['culling', 'Culling', 'cull', 'Picking the best photos and setting the rest aside.'],
	['crop', 'Crop', 'cropping, cropped', 'Trimming the edges of a picture.'],
	['image-noise', 'Image noise', 'grain, grainy', 'Speckles in a dark or high-ISO picture.'],
	[
		'focal-length',
		'Focal length',
		'focal lengths',
		'How zoomed in a lens is, in millimetres. Bigger numbers look closer.'
	],
	[
		'prime-lens',
		'Prime lens',
		'prime lenses',
		'A lens that does not zoom, usually sharper and better in low light.'
	],
	[
		'zoom-lens',
		'Zoom lens',
		'zoom lenses',
		'A lens that can go from wide to close without moving.'
	],
	[
		'bounce-flash',
		'Bounce flash',
		'bounced flash',
		'Pointing a flash at a ceiling or wall so the light is softer.'
	],
	[
		'memory-card',
		'Memory card',
		'memory cards, SD card, SD cards',
		'The small card a camera saves photos and video to.'
	],

	// ---------- the booth ----------
	[
		'run-sheet',
		'Run sheet',
		'run sheets, running order',
		'The order of the service with times and cues, item by item.'
	],
	[
		'intercom',
		'Intercom',
		'comms, intercom headset',
		'Headsets that let the booth and stage talk during the service without the room hearing.'
	],
	[
		'gaffer-tape',
		'Gaffer tape',
		'gaff tape, gaffer',
		'Strong cloth tape for cables that peels off clean.'
	],
	[
		'over-under',
		'Over-under',
		'over under, over-under coiling',
		'A way of coiling cable, alternating loops, so it never tangles or twists.'
	],
	[
		'firmware',
		'Firmware',
		'firmware update, firmware updates',
		'The software built into a device like a desk or camera.'
	],
	[
		'network-switch',
		'Network switch',
		'network switches, ethernet switch',
		'A box that joins network cables so devices can talk to each other.'
	],
	[
		'power-cycle',
		'Power cycle',
		'power-cycle, power cycling',
		'Turning a device fully off, waiting a few seconds, and turning it back on.'
	],
	[
		'pack-down',
		'Pack-down',
		'pack down, packdown',
		'Putting everything away after the service, ready for next time.'
	]
];
