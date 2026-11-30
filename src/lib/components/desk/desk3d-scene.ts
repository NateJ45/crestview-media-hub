// The sound desk trainer's 3D view, the three.js side (DESIGN.md "Desk trainer, 3D view").
// Loaded ONLY by dynamic import from Desk3D.svelte when someone presses "Rotate in 3D": never in
// the page's first bundle, never on any other route. Draws on demand (a frame when something
// moves, nothing in between), pauses off screen, caps the pixel ratio at 2 and frees every
// geometry, texture and the renderer on leave. The maths lives in #lib/desk3d.ts.
import {
	AgXToneMapping,
	BackSide,
	Box3,
	BoxGeometry,
	CanvasTexture,
	Color,
	DirectionalLight,
	HemisphereLight,
	Mesh,
	MeshStandardMaterial,
	Object3D,
	PCFSoftShadowMap,
	PMREMGenerator,
	PerspectiveCamera,
	Quaternion,
	Raycaster,
	RepeatWrapping,
	SRGBColorSpace,
	Scene,
	SpotLight,
	Vector2,
	Vector3,
	WebGLRenderer,
	type Material,
	type Texture
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
	ORBIT_LIMITS,
	clampValue,
	fromOrbit,
	moveMs,
	pick3d,
	presetPose,
	spotBox,
	stepOrbit,
	toOrbit,
	tweenPose,
	type Desk3dControl,
	type Desk3dSet,
	type OrbitStep,
	type Vec3
} from '#lib/desk3d.js';
import type { Box } from '#lib/desk.js';

export interface SceneOptions {
	canvas: HTMLCanvasElement;
	set: Desk3dSet;
	/** The glTF binary, already unpacked. */
	glb: ArrayBuffer;
	dark: boolean;
	reduced: () => boolean;
	/** Control id (node name) -> trainer key, for every control the trainer has words for. */
	owner: ReadonlyMap<string, string>;
	/** After every drawn frame (the ring follows the control). */
	onframe: () => void;
	/** When the person turns or zooms by hand (presets no longer match). */
	onorbit?: () => void;
}

export interface DeskScene {
	setDark(dark: boolean): void;
	/** Light these ids (the current control) and drop the light from the last ones. */
	highlight(ids: readonly string[]): void;
	/** Move to a preset view, smoothly unless reduced motion. */
	showPreset(view: string, instant?: boolean): void;
	/** True when every id's centre is on screen and in front of the desk. */
	inView(ids: readonly string[]): boolean;
	step(step: OrbitStep): void;
	/** The trainer key a tap at (clientX, clientY) means, or null. */
	pick(clientX: number, clientY: number): string | null;
	/** The node the pointer is on, when it is one of `ids` (to start a drag), else null. */
	hitNode(clientX: number, clientY: number, ids: readonly string[]): string | null;
	/** The union of the ids' boxes on screen, in fractions of the canvas; null when off screen. */
	project(ids: readonly string[]): Box | null;
	/** The pixel length on screen of a fader's travel (for drags). */
	travelPx(node: string): number;
	/** Turn a knob (degrees) or slide a fader (metres from rest). A visual aid only. */
	setValue(node: string, value: number): void;
	/** Words for the text alternative: what the camera faces now. */
	facing(): string;
	setPaused(paused: boolean): void;
	setInteractive(on: boolean): void;
	resize(): void;
	dispose(): void;
}

const v3 = (a: Vec3) => new Vector3(a[0], a[1], a[2]);
const arr = (v: Vector3): Vec3 => [v.x, v.y, v.z];

/**
 * The room round the desk (2026-11-30, Nathan: "like it's in an actual room on a desk with real
 * light hitting it"). The desk sits on a wooden table in a plain room; a ceiling spot casts soft
 * shadows, a window-side fill and a cool rim give black knobs and buttons their edges, and the
 * room's own reflections (three's RoomEnvironment) light the metal. Evening room in the dark
 * theme, daylight in the light one; the desk is lit about the same in both, so it always reads.
 */
/**
 * The desk's shell in real-time light. The model keeps the colours the Cycles renders were made
 * with (about 0.18, mid grey), which only looked dark under the renders' dim studio light; in a
 * lit room the real desk is charcoal, so the viewer sets these surfaces to it (linear RGB).
 * Buttons, legends, lamps and screens keep the model's own colours.
 */
const SHELL: Record<string, [number, number, number]> = {
	x32_panel: [0.042, 0.041, 0.04],
	x32_bezel: [0.042, 0.041, 0.04],
	x32_pad: [0.042, 0.041, 0.04],
	x32_cheek: [0.042, 0.041, 0.04],
	x32_strip_dark: [0.036, 0.035, 0.034],
	x32_strip_light: [0.05, 0.049, 0.048],
	x32_plate: [0.05, 0.049, 0.048],
	x32_body: [0.04, 0.039, 0.038],
	x32_rear_plate: [0.045, 0.044, 0.043],
	x32_endcap: [0.03, 0.03, 0.03]
};

const LOOK = {
	dark: {
		wall: 0x3b3934,
		floor: 0x2b2a2c,
		table: 0x5a3f2b,
		sky: 0xfff1dc,
		ground: 0x3a2c22,
		hemi: 0.32,
		spot: 0xffe6c4,
		spotI: 14,
		fill: 0xffe9d0,
		fillI: 0.45,
		rimI: 0.7,
		env: 0.35,
		exposure: 0.95
	},
	light: {
		wall: 0xe4e0d8,
		floor: 0x8f8a84,
		table: 0x7a5a3e,
		sky: 0xffffff,
		ground: 0x6e5a48,
		hemi: 0.45,
		spot: 0xfff6ea,
		spotI: 13,
		fill: 0xeef4ff,
		fillI: 0.6,
		rimI: 0.6,
		env: 0.45,
		exposure: 0.95
	}
} as const;

/** A subtle wood grain, drawn once (no image to download). */
function woodTexture(): CanvasTexture | null {
	if (typeof document === 'undefined') return null;
	const c = document.createElement('canvas');
	c.width = 512;
	c.height = 512;
	const g = c.getContext('2d');
	if (!g) return null;
	g.fillStyle = '#c9a27c';
	g.fillRect(0, 0, 512, 512);
	let seed = 7;
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	for (let i = 0; i < 140; i++) {
		const y = rnd() * 512;
		g.strokeStyle = `rgba(90, 60, 35, ${0.06 + rnd() * 0.12})`;
		g.lineWidth = 1 + rnd() * 3;
		g.beginPath();
		g.moveTo(0, y);
		for (let x = 0; x <= 512; x += 32)
			g.lineTo(x, y + Math.sin(x / 60 + i) * 4 + (rnd() - 0.5) * 2);
		g.stroke();
	}
	const t = new CanvasTexture(c);
	t.colorSpace = SRGBColorSpace;
	t.wrapS = t.wrapT = RepeatWrapping;
	t.repeat.set(2, 1);
	return t;
}

export async function createDeskScene(o: SceneOptions): Promise<DeskScene> {
	const { canvas, set } = o;
	const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
	renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
	renderer.outputColorSpace = SRGBColorSpace;
	renderer.toneMapping = AgXToneMapping;
	// Soft shadows, worked out only when something moves (a knob, a fader), never per frame:
	// turning the camera does not change where shadows fall.
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFSoftShadowMap;
	renderer.shadowMap.autoUpdate = false;

	const scene = new Scene();
	const pmrem = new PMREMGenerator(renderer);
	const room = new RoomEnvironment();
	const envMap = pmrem.fromScene(room, 0.04).texture;
	room.dispose?.();
	scene.environment = envMap;

	const hemi = new HemisphereLight();
	// The ceiling light over the desk: the one that casts shadows.
	const spot = new SpotLight(0xffffff, 1, 0, Math.PI / 5, 0.75, 2);
	spot.position.set(0.5, 2.3, 1.2);
	spot.castShadow = true;
	spot.shadow.mapSize.setScalar(window.innerWidth < 700 ? 1024 : 2048);
	spot.shadow.bias = -0.0002;
	spot.shadow.normalBias = 0.008;
	spot.shadow.camera.near = 0.8;
	spot.shadow.camera.far = 5;
	// Daylight from a window to the left, and a cool light from behind for the knobs' edges.
	const fill = new DirectionalLight(0xffffff);
	fill.position.set(-1.6, 1.3, 0.7);
	const rim = new DirectionalLight(0xdfe8ff);
	rim.position.set(0.7, 1.1, -1.6);
	scene.add(hemi, spot, spot.target, fill, rim);

	const gltf = await new GLTFLoader().parseAsync(o.glb, '');
	const model = gltf.scene;
	model.traverse((n) => {
		if (!(n instanceof Mesh)) return;
		n.castShadow = true;
		n.receiveShadow = true;
		for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
			const tone = SHELL[m.name];
			if (tone !== undefined && m instanceof MeshStandardMaterial)
				m.color.setRGB(tone[0], tone[1], tone[2]);
		}
	});
	scene.add(model);
	const deskBox = new Box3().setFromObject(model);
	const top = deskBox.min.y;
	const mid = deskBox.getCenter(new Vector3());
	spot.target.position.copy(mid);
	// A wooden table under the desk, the floor, and the walls and ceiling round them.
	const wood = woodTexture();
	const tableMat = new MeshStandardMaterial({ map: wood, roughness: 0.55, metalness: 0 });
	const table = new Mesh(new BoxGeometry(1.7, 0.04, 1.05), tableMat);
	table.position.set(mid.x, top - 0.02, mid.z + 0.08);
	table.receiveShadow = true;
	const floorY = top - 0.75;
	const roomMat = new MeshStandardMaterial({ side: BackSide, roughness: 0.95 });
	const walls = new Mesh(new BoxGeometry(7, 3.5, 6), roomMat);
	walls.position.set(0, floorY + 1.75, 0);
	const floorMat = new MeshStandardMaterial({ roughness: 0.9 });
	const floor = new Mesh(new BoxGeometry(7, 0.01, 6), floorMat);
	floor.position.set(0, floorY, 0);
	floor.receiveShadow = true;
	scene.add(table, walls, floor);

	// Controls by node name, their rest pose, and the meshes under each (for the light).
	const nodes = new Map<string, Object3D>();
	model.traverse((n) => {
		if (n.name && set.controls[n.name]) nodes.set(n.name, n);
	});
	const rest = new Map<string, { pos: Vector3; quat: Quaternion }>();
	for (const [name, n] of nodes)
		rest.set(name, { pos: n.position.clone(), quat: n.quaternion.clone() });
	const ownerOf = (obj: Object3D | null): string | null => {
		for (let n: Object3D | null = obj; n; n = n.parent) {
			const k = o.owner.get(n.name);
			if (k) return k;
		}
		return null;
	};
	const nodeOf = (obj: Object3D | null): string | null => {
		for (let n: Object3D | null = obj; n; n = n.parent) if (nodes.has(n.name)) return n.name;
		return null;
	};

	const camera = new PerspectiveCamera(40, 1.5, 0.02, 20);
	const controls = new OrbitControls(camera, canvas);
	controls.enableDamping = true;
	controls.dampingFactor = 0.12;
	controls.minPolarAngle = ORBIT_LIMITS.minPolar;
	controls.maxPolarAngle = ORBIT_LIMITS.maxPolar;
	controls.minDistance = ORBIT_LIMITS.minDistance;
	controls.maxDistance = ORBIT_LIMITS.maxDistance;
	controls.screenSpacePanning = true;
	controls.zoomToCursor = true;
	// Keep the point it turns round on the desk, so panning never loses it.
	const bounds = new Box3(new Vector3(-0.5, 0, -0.4), new Vector3(0.5, 0.25, 0.4));

	function applyLook(dark: boolean) {
		const l = dark ? LOOK.dark : LOOK.light;
		scene.background = new Color(l.wall);
		roomMat.color.setHex(l.wall);
		floorMat.color.setHex(l.floor);
		tableMat.color.setHex(wood ? 0xffffff : l.table);
		if (wood) tableMat.color.setHex(dark ? 0x9a8070 : 0xffffff);
		hemi.color.setHex(l.sky);
		hemi.groundColor.setHex(l.ground);
		hemi.intensity = l.hemi;
		spot.color.setHex(l.spot);
		spot.intensity = l.spotI;
		fill.color.setHex(l.fill);
		fill.intensity = l.fillI;
		rim.intensity = l.rimI;
		scene.environmentIntensity = l.env;
		renderer.toneMappingExposure = l.exposure;
		renderer.shadowMap.needsUpdate = true;
	}
	applyLook(o.dark);

	// ---- drawing on demand ----
	let raf = 0;
	let paused = false;
	let tween: {
		from: { position: Vec3; target: Vec3 };
		to: { position: Vec3; target: Vec3 };
		fovFrom: number;
		fovTo: number;
		start: number;
		ms: number;
	} | null = null;
	function frame(now: number) {
		raf = 0;
		let moving = false;
		if (tween) {
			const t = tween.ms ? Math.min(1, (now - tween.start) / tween.ms) : 1;
			const p = tweenPose(tween.from, tween.to, t);
			camera.position.copy(v3(p.position));
			controls.target.copy(v3(p.target));
			camera.fov = tween.fovFrom + (tween.fovTo - tween.fovFrom) * t;
			camera.updateProjectionMatrix();
			if (t >= 1) {
				tween = null;
				controls.enabled = interactive;
			} else moving = true;
		}
		if (!tween) moving = controls.update() || moving;
		camera.lookAt(controls.target);
		renderer.render(scene, camera);
		o.onframe();
		if (moving) request();
	}
	function request() {
		if (!raf && !paused) raf = requestAnimationFrame(frame);
	}
	let byHand = false;
	controls.addEventListener('start', () => (byHand = true));
	controls.addEventListener('end', () => (byHand = false));
	controls.addEventListener('change', () => {
		controls.target.clamp(bounds.min, bounds.max);
		if (byHand) o.onorbit?.();
		request();
	});

	function moveTo(to: { position: Vec3; target: Vec3; fov?: number }, ms: number) {
		const from = { position: arr(camera.position), target: arr(controls.target) };
		tween = {
			from,
			to,
			fovFrom: camera.fov,
			fovTo: to.fov ?? camera.fov,
			start: performance.now(),
			ms
		};
		controls.enabled = false;
		request();
	}

	function showPreset(view: string, instant = false) {
		const cam = set.cameras[view];
		if (!cam) return;
		const pose = presetPose(cam);
		const from = { position: arr(camera.position), target: arr(controls.target) };
		moveTo(pose, instant ? 0 : moveMs(from, pose, o.reduced()));
	}

	// ---- the light on the current control: an emissive lift (the ring is drawn by the page) ----
	const lit = new Map<Mesh, Material | Material[]>();
	function highlight(ids: readonly string[]) {
		for (const [mesh, mat] of lit) {
			const own = mesh.material;
			for (const m of Array.isArray(own) ? own : [own]) m.dispose();
			mesh.material = mat;
		}
		lit.clear();
		for (const id of ids) {
			nodes.get(id)?.traverse((n) => {
				if (!(n instanceof Mesh) || lit.has(n)) return;
				lit.set(n, n.material);
				const lift = (m: Material) => {
					const c = m.clone();
					if (c instanceof MeshStandardMaterial) {
						c.emissive = new Color(0x6f9bff);
						c.emissiveIntensity = 0.55;
					}
					return c;
				};
				n.material = Array.isArray(n.material) ? n.material.map(lift) : lift(n.material);
			});
		}
		request();
	}

	// ---- screen maths ----
	const size = new Vector2();
	const ndc = (v: Vector3) => v.clone().project(camera);
	// Every control rests with its local +y along the panel's normal, so a control faces the
	// camera when that normal points towards it: cheap enough to check every frame, and it keeps
	// the ring off a control on the far side of the desk.
	const up = new Vector3();
	const faces = (n: Object3D) => {
		up.set(0, 1, 0).applyQuaternion(n.getWorldQuaternion(new Quaternion()));
		return up.dot(camera.position.clone().sub(n.getWorldPosition(new Vector3()))) > 0;
	};
	function project(ids: readonly string[]): Box | null {
		const box = new Box3();
		for (const id of ids) {
			const n = nodes.get(id);
			if (n && faces(n)) box.expandByObject(n);
		}
		if (box.isEmpty()) return null;
		let x0 = Infinity;
		let y0 = Infinity;
		let x1 = -Infinity;
		let y1 = -Infinity;
		for (const x of [box.min.x, box.max.x])
			for (const y of [box.min.y, box.max.y])
				for (const z of [box.min.z, box.max.z]) {
					const p = ndc(new Vector3(x, y, z));
					if (p.z > 1) return null;
					x0 = Math.min(x0, (p.x + 1) / 2);
					x1 = Math.max(x1, (p.x + 1) / 2);
					y0 = Math.min(y0, (1 - p.y) / 2);
					y1 = Math.max(y1, (1 - p.y) / 2);
				}
		if (x1 < 0 || y1 < 0 || x0 > 1 || y0 > 1) return null;
		return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
	}
	const ray = new Raycaster();
	/** Is something else in front of this control's centre, as the camera sees it? */
	function hidden(c: Desk3dControl): boolean {
		const centre = v3(c.center);
		const dir = centre.clone().sub(camera.position);
		const dist = dir.length();
		ray.set(camera.position, dir.normalize());
		ray.far = dist + c.radius;
		const first = ray.intersectObject(model, true)[0];
		if (!first) return false;
		return nodeOf(first.object) !== c.node && first.distance < dist - c.radius * 1.5;
	}
	function inView(ids: readonly string[]): boolean {
		return ids.every((id) => {
			const c = set.controls[id];
			if (!c) return false;
			const p = ndc(v3(c.center));
			return Math.abs(p.x) < 0.92 && Math.abs(p.y) < 0.92 && p.z < 1 && !hidden(c);
		});
	}
	function toNdc(clientX: number, clientY: number) {
		const r = canvas.getBoundingClientRect();
		return {
			r,
			px: (clientX - r.left) / r.width,
			py: (clientY - r.top) / r.height,
			v: new Vector2(
				((clientX - r.left) / r.width) * 2 - 1,
				-((clientY - r.top) / r.height) * 2 + 1
			)
		};
	}
	function pick(clientX: number, clientY: number): string | null {
		const { r, px, py, v } = toNdc(clientX, clientY);
		ray.setFromCamera(v, camera);
		ray.far = Infinity;
		const first = ray.intersectObject(model, true)[0];
		const direct = first ? ownerOf(first.object) : null;
		// Near misses: every trainer control drawn within reach of the tap, not behind the desk.
		const reach = 44;
		const spots: { key: string; box: Box }[] = [];
		for (const [id, key] of o.owner) {
			const c = set.controls[id];
			if (!c) continue;
			const p = ndc(v3(c.center));
			if (p.z > 1) continue;
			const sx = (p.x + 1) / 2;
			const sy = (1 - p.y) / 2;
			if (Math.abs(sx - px) * r.width > reach || Math.abs(sy - py) * r.height > reach) continue;
			const edge = ndc(v3(c.center).add(camera.up.clone().multiplyScalar(c.radius)));
			const rad = Math.max(Math.abs(edge.x - p.x), Math.abs(edge.y - p.y)) / 2;
			if (hidden(c)) continue;
			spots.push({ key, box: spotBox(sx, sy, rad * (r.height / r.width), rad) });
		}
		return pick3d(direct, px, py, spots, 44 / r.width, 44 / r.height);
	}
	function hitNode(clientX: number, clientY: number, ids: readonly string[]): string | null {
		const { v } = toNdc(clientX, clientY);
		ray.setFromCamera(v, camera);
		ray.far = Infinity;
		const first = ray.intersectObject(model, true)[0];
		const name = first ? nodeOf(first.object) : null;
		return name && ids.includes(name) ? name : null;
	}
	function travelPx(node: string): number {
		const c = set.controls[node];
		const n = nodes.get(node);
		if (!c?.axis || !c.range || !n?.parent) return 120;
		const r = canvas.getBoundingClientRect();
		const dir = v3(c.axis).applyQuaternion(rest.get(node)!.quat);
		const a = n.parent.localToWorld(rest.get(node)!.pos.clone().addScaledVector(dir, c.range[0]));
		const b = n.parent.localToWorld(rest.get(node)!.pos.clone().addScaledVector(dir, c.range[1]));
		const pa = ndc(a);
		const pb = ndc(b);
		return Math.hypot(((pa.x - pb.x) / 2) * r.width, ((pa.y - pb.y) / 2) * r.height);
	}
	function setValue(node: string, value: number) {
		const c = set.controls[node];
		const n = nodes.get(node);
		const r = rest.get(node);
		if (!c?.axis || !n || !r) return;
		const v = clampValue(c, value);
		const axis = v3(c.axis).normalize();
		if (c.kind === 'fader') {
			n.position.copy(r.pos).addScaledVector(axis.applyQuaternion(r.quat), v);
		} else {
			// Clockwise seen from above is a negative turn about the knob's up axis.
			n.quaternion
				.copy(r.quat)
				.multiply(new Quaternion().setFromAxisAngle(axis, (-v * Math.PI) / 180));
		}
		renderer.shadowMap.needsUpdate = true;
		request();
	}

	function facing(): string {
		const t = arr(controls.target);
		const orbit = toOrbit(arr(camera.position), t);
		const deg = (orbit.azimuth * 180) / Math.PI;
		const tilt = (orbit.polar * 180) / Math.PI;
		const side =
			Math.abs(deg) < 30
				? 'the front, where the operator sits'
				: Math.abs(deg) > 150
					? 'the back'
					: deg < 0
						? 'the left-hand end'
						: 'the right-hand end';
		const height =
			tilt < 25 ? 'from high above' : tilt > 75 ? 'from desk height' : 'from above at an angle';
		return `Looking at the desk from ${side}, ${height}.`;
	}

	let interactive = true;
	function setInteractive(on: boolean) {
		interactive = on;
		if (!tween) controls.enabled = on;
	}

	function resize() {
		const r = canvas.parentElement?.getBoundingClientRect();
		if (!r || r.width < 2 || r.height < 2) return;
		renderer.getSize(size);
		if (Math.round(size.x) === Math.round(r.width) && Math.round(size.y) === Math.round(r.height))
			return;
		renderer.setSize(r.width, r.height, false);
		camera.aspect = r.width / r.height;
		camera.updateProjectionMatrix();
		request();
	}

	resize();
	showPreset('operator-seat', true);

	return {
		setDark(dark) {
			applyLook(dark);
			request();
		},
		highlight,
		showPreset,
		inView,
		step(s) {
			const t = arr(controls.target);
			const next = stepOrbit(toOrbit(arr(camera.position), t), s);
			const to = { position: fromOrbit(next, t), target: t };
			moveTo(to, o.reduced() ? 0 : 220);
		},
		pick,
		hitNode,
		project,
		travelPx,
		setValue,
		facing,
		setPaused(p) {
			paused = p;
			if (p && raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
			if (!p) request();
		},
		setInteractive,
		resize,
		dispose() {
			if (raf) cancelAnimationFrame(raf);
			raf = 0;
			paused = true;
			controls.dispose();
			highlight([]);
			const textures = new Set<Texture>();
			scene.traverse((n) => {
				if (!(n instanceof Mesh)) return;
				n.geometry.dispose();
				for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
					for (const v of Object.values(m))
						if (v && (v as Texture).isTexture) textures.add(v as Texture);
					m.dispose();
				}
			});
			for (const t of textures) t.dispose();
			envMap.dispose();
			pmrem.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
