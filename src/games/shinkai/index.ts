import * as THREE from "three";
import type { GameContext } from "../types";
import { buildJellies, buildPillars, hitJelly, updateJellies } from "./hazards";
import { createHud } from "./hud";
import { createInput } from "./input";
import { buildSubmarine } from "./submarine";
import {
	buildWorld,
	CEILING_Y,
	type Chest,
	chooseChestSpots,
	glowTexture,
	placeChests,
	terrainHeight,
	trenchOffset,
	WORLD_RADIUS,
} from "./world";

const CHEST_COUNT = 5;
const OXYGEN_MAX = 160; // 秒
const OXYGEN_BONUS = 15; // 宝箱1つで回復する秒数
const HULL_MAX = 100;
const JELLY_DAMAGE = 22;
const INVULN_TIME = 1.4; // 被弾直後の無敵時間（秒）
const SONAR_COOLDOWN = 3.5;
const FIND_RADIUS = 5.5;
const START = new THREE.Vector3(0, 9, 0);
const BEST_KEY = "yurudeep-games:shinkai:best";

type Phase = "title" | "playing" | "ended";
type EndReason = "won" | "oxygen" | "hull";

export function mount({ root, isTouch }: GameContext) {
	// --- three.js の土台 ---
	const renderer = new THREE.WebGLRenderer({
		antialias: true,
		powerPreference: "high-performance",
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.15;
	root.appendChild(renderer.domElement);
	renderer.domElement.style.display = "block";

	const scene = new THREE.Scene();
	const waterColor = new THREE.Color("#05203a");
	scene.background = waterColor;
	scene.fog = new THREE.FogExp2(waterColor, 0.024);

	const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);

	scene.add(new THREE.HemisphereLight("#4a86b0", "#101a22", 1.4));
	const surfaceLight = new THREE.DirectionalLight("#7fc4ff", 0.5);
	surfaceLight.position.set(20, 100, 10);
	scene.add(surfaceLight);

	const time = { value: 0 };
	const glowTex = glowTexture();
	const { rand, snow } = buildWorld(scene, 20261202, time, glowTex);
	// 岩の塔（スタート地点と海溝の中は避ける）
	const { group: pillarGroup, pillars } = buildPillars(
		rand,
		(x, z) =>
			Math.hypot(x - START.x, z - START.z) < 26 ||
			Math.abs(trenchOffset(x, z)) < 22,
	);
	scene.add(pillarGroup);
	const spots = chooseChestSpots(rand, CHEST_COUNT, pillars);
	const chests = placeChests(rand, spots, glowTex);
	const { group: jellyGroup, jellies } = buildJellies(
		rand,
		glowTex,
		chests.map((c) => c.group.position),
		START,
	);
	scene.add(jellyGroup);
	// ソナーで探知したとき、霧を無視して遠くからでも見える目印
	const beacons = chests.map((chest) => {
		const s = new THREE.Sprite(
			new THREE.SpriteMaterial({
				map: glowTex,
				color: "#ffd75e",
				transparent: true,
				opacity: 0,
				blending: THREE.AdditiveBlending,
				depthWrite: false,
				depthTest: false,
				fog: false,
			}),
		);
		s.scale.setScalar(6);
		s.position.copy(chest.group.position).add(new THREE.Vector3(0, 2, 0));
		scene.add(s);
		return s;
	});
	for (const c of chests) scene.add(c.group);

	const sub = buildSubmarine();
	scene.add(sub.group);

	// ソナーの波紋
	const ring = new THREE.Mesh(
		new THREE.RingGeometry(0.9, 1, 96),
		new THREE.MeshBasicMaterial({
			color: "#8ff0ff",
			transparent: true,
			opacity: 0,
			blending: THREE.AdditiveBlending,
			depthWrite: false,
			side: THREE.DoubleSide,
			fog: false,
		}),
	);
	ring.rotation.x = -Math.PI / 2;
	scene.add(ring);

	// 泡（プロペラの後ろから出る）
	const BUBBLES = 80;
	const bubblePos = new Float32Array(BUBBLES * 3).fill(-9999);
	const bubbleLife = new Float32Array(BUBBLES);
	const bubbleGeo = new THREE.BufferGeometry();
	bubbleGeo.setAttribute("position", new THREE.BufferAttribute(bubblePos, 3));
	const bubbles = new THREE.Points(
		bubbleGeo,
		new THREE.PointsMaterial({
			map: glowTex,
			color: "#d8f4ff",
			size: 0.28,
			transparent: true,
			opacity: 0.75,
			depthWrite: false,
		}),
	);
	bubbles.frustumCulled = false;
	scene.add(bubbles);
	let bubbleCursor = 0;
	let bubbleAcc = 0;

	const input = createInput(root, isTouch);
	const hud = createHud(root, CHEST_COUNT);

	// --- 効果音（WebAudio で合成。素材ファイルなし） ---
	let audio: AudioContext | null = null;
	const ensureAudio = () => {
		if (!audio) {
			const Ctor =
				window.AudioContext ??
				(window as unknown as { webkitAudioContext: typeof AudioContext })
					.webkitAudioContext;
			if (Ctor) audio = new Ctor();
		}
		audio?.resume();
	};
	const beep = (
		freq: number,
		delay: number,
		dur: number,
		vol: number,
		type: OscillatorType = "sine",
	) => {
		if (!audio) return;
		const t = audio.currentTime + delay;
		const osc = audio.createOscillator();
		const gain = audio.createGain();
		osc.type = type;
		osc.frequency.setValueAtTime(freq, t);
		gain.gain.setValueAtTime(0.0001, t);
		gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
		gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		osc.connect(gain).connect(audio.destination);
		osc.start(t);
		osc.stop(t + dur + 0.05);
	};

	// --- ゲームの状態 ---
	let phase: Phase = "title";
	const pos = START.clone();
	let yaw = 0;
	let speed = 0;
	let vy = 0;
	let oxygen = OXYGEN_MAX;
	let found = 0;
	let elapsed = 0;
	let sonarCd = 0;
	let ringT = -1;
	let pingTarget: Chest | null = null;
	let compassT = 0;
	let wallWarnCd = 0;
	let hull = HULL_MAX;
	let invuln = 0;
	let shake = 0;
	const camPos = new THREE.Vector3();
	const camLook = new THREE.Vector3();

	function resetGame() {
		pos.copy(START);
		yaw = 0;
		speed = 0;
		vy = 0;
		oxygen = OXYGEN_MAX;
		hull = HULL_MAX;
		invuln = 0;
		shake = 0;
		found = 0;
		elapsed = 0;
		sonarCd = 0;
		ringT = -1;
		pingTarget = null;
		compassT = 0;
		for (const c of chests) {
			c.found = false;
			c.openT = 0;
			c.pingT = 0;
			c.lid.rotation.x = 0;
		}
		hud.setChests(0);
		hud.showCompass(0, 0, 0, 0);
	}

	const fmtTime = (s: number) =>
		`${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
	const controlsHint = isTouch
		? "左のスティックで進む・曲がる、右の ▲▼ で上下、SONAR で宝箱の方角を探る"
		: "W A S D / 矢印で移動、E・Q（Shift・Z）で上下、Space でソナー";

	function showTitle() {
		hud.showOverlay(
			`<div>
				<h1>しんかい たからさがし</h1>
				<p>深海に沈んだ ${CHEST_COUNT} つの宝箱を、酸素が尽きる前に見つけ出そう。</p>
				<p>宝箱は海底だけでなく、岩の塔の上や海溝の底にもある。光るクラゲと岩には要注意。</p>
				<p class="sk-small">${controlsHint}</p>
				<div class="sk-cta">${isTouch ? "タップ" : "クリック"}してもぐる</div>
			</div>`,
			startGame,
		);
	}

	function startGame() {
		ensureAudio();
		resetGame();
		input.state.sonar = false;
		phase = "playing";
		hud.toast("ソナーで宝箱の方角を探ろう");
	}

	function endGame(reason: EndReason) {
		phase = "ended";
		let body: string;
		if (reason === "won") {
			const prev = Number(localStorage.getItem(BEST_KEY) ?? "0");
			const isBest = !prev || elapsed < prev;
			if (isBest) localStorage.setItem(BEST_KEY, String(elapsed));
			body = `<h1>ぜんぶ見つけた！</h1>
				<p>タイム ${fmtTime(elapsed)}　/　残りの酸素 ${Math.ceil(oxygen)} 秒</p>
				<p class="sk-small">${isBest ? "自己ベスト更新！" : `自己ベスト ${fmtTime(prev)}`}</p>`;
			[523, 659, 784, 1047].forEach((f, i) => {
				beep(f, i * 0.12, 0.5, 0.18, "triangle");
			});
		} else {
			const [title, tip] =
				reason === "hull"
					? [
							"船体が持たなかった…",
							"クラゲは上下にただよう。真上か真下をすり抜けよう",
						]
					: ["酸素が尽きた…", "ソナーはこまめに打つのがコツ"];
			body = `<h1>${title}</h1>
				<p>見つけた宝箱 ${found} / ${CHEST_COUNT}</p>
				<p class="sk-small">${tip}</p>`;
			beep(220, 0, 0.8, 0.15, "sawtooth");
		}
		hud.showOverlay(
			`<div>${body}<div class="sk-cta">もう一度もぐる</div></div>`,
			startGame,
		);
	}

	function fireSonar() {
		sonarCd = SONAR_COOLDOWN;
		ringT = 0;
		hud.pulse();
		ring.position.set(pos.x, pos.y - 0.5, pos.z);
		beep(1400, 0, 0.7, 0.2);
		let best: Chest | null = null;
		let bestD = Number.POSITIVE_INFINITY;
		for (const c of chests) {
			if (c.found) continue;
			const d = c.group.position.distanceTo(pos);
			if (d < bestD) {
				bestD = d;
				best = c;
			}
		}
		pingTarget = best;
		if (best) {
			// 遠いほど遅れてエコーが返る
			const delay = Math.min(1.2, bestD / 120);
			beep(1100, delay, 0.5, 0.08);
			setTimeout(() => {
				if (best && !best.found) best.pingT = 2.5;
				compassT = 6;
			}, delay * 1000);
		}
	}

	function collect(chest: Chest) {
		chest.found = true;
		chest.openT = 0.001;
		found += 1;
		oxygen = Math.min(OXYGEN_MAX, oxygen + OXYGEN_BONUS);
		hud.setChests(found);
		[880, 1175, 1568].forEach((f, i) => {
			beep(f, i * 0.09, 0.35, 0.15, "triangle");
		});
		if (pingTarget === chest) {
			pingTarget = null;
			compassT = 0;
		}
		if (found >= CHEST_COUNT) {
			setTimeout(() => phase === "playing" && endGame("won"), 900);
		} else {
			hud.toast(
				`宝箱をみつけた！ 酸素 +${OXYGEN_BONUS} 秒（のこり ${CHEST_COUNT - found} 個）`,
			);
		}
	}

	function damage(amount: number, message: string) {
		if (invuln > 0 || phase !== "playing") return;
		hull = Math.max(0, hull - amount);
		invuln = INVULN_TIME;
		shake = 0.5;
		hud.hurt();
		hud.toast(message, 1400);
		beep(90, 0, 0.35, 0.3, "sawtooth");
		beep(60, 0.05, 0.4, 0.25, "square");
		if (hull <= 0) endGame("hull");
	}

	// --- 1フレームの更新 ---
	const forwardV = new THREE.Vector3();
	function update(dt: number) {
		time.value += dt;
		const t = time.value;

		if (phase === "playing") {
			elapsed += dt;
			oxygen -= dt;
			const inp = input.poll();
			yaw +=
				inp.turn *
				1.7 *
				dt *
				(0.6 + 0.4 * Math.min(1, Math.abs(speed) / 6 + 0.5));
			const targetSpeed = inp.forward >= 0 ? inp.forward * 13 : inp.forward * 5;
			speed += (targetSpeed - speed) * Math.min(1, dt * 1.8);
			vy += (inp.rise * 7 - vy) * Math.min(1, dt * 2.5);
			if (inp.sonar) {
				inp.sonar = false;
				if (sonarCd <= 0) fireSonar();
			}
			sonarCd = Math.max(0, sonarCd - dt);
			wallWarnCd = Math.max(0, wallWarnCd - dt);

			forwardV.set(Math.sin(yaw), 0, Math.cos(yaw));
			pos.addScaledVector(forwardV, speed * dt);
			pos.y += vy * dt;

			// 外周の壁と、海面・海底
			const r = Math.hypot(pos.x, pos.z);
			const limit = WORLD_RADIUS - 6;
			if (r > limit) {
				pos.x *= limit / r;
				pos.z *= limit / r;
				speed *= 0.5;
				if (wallWarnCd <= 0) {
					hud.toast("この先は深すぎて潜れない");
					wallWarnCd = 3;
				}
			}
			const floor = terrainHeight(pos.x, pos.z) + 1.6;
			if (pos.y < floor) {
				pos.y = floor;
				vy = Math.max(0, vy);
			}
			if (pos.y > CEILING_Y) {
				pos.y = CEILING_Y;
				vy = Math.min(0, vy);
			}

			// 岩の塔：上に乗るか、横から当たれば押し戻して船体にダメージ
			for (const p of pillars) {
				const dx = pos.x - p.x;
				const dz = pos.z - p.z;
				const d = Math.hypot(dx, dz);
				const reach = p.r + 1.6;
				if (d >= reach || pos.y > p.top + 1.4) continue;
				if (pos.y > p.top - 0.6) {
					pos.y = p.top + 1.4;
					vy = Math.max(0, vy);
					continue;
				}
				const nx = dx / (d || 1);
				const nz = dz / (d || 1);
				pos.x = p.x + nx * reach;
				pos.z = p.z + nz * reach;
				const impact = -(forwardV.x * nx + forwardV.z * nz) * speed;
				if (impact > 6)
					damage(Math.min(35, 8 + (impact - 6) * 3), "岩にぶつかった！");
				speed *= 0.3;
			}

			invuln = Math.max(0, invuln - dt);
			const jelly = hitJelly(jellies, pos);
			if (jelly && invuln <= 0) {
				// 刺されたら、クラゲから離れる向きに弾かれる
				const away = new THREE.Vector3()
					.subVectors(pos, jelly.pos)
					.setY(0)
					.normalize();
				pos.addScaledVector(away, 2.5);
				speed = Math.min(speed, 2);
				damage(JELLY_DAMAGE, "クラゲに刺された！");
			}

			for (const c of chests) {
				if (!c.found && c.group.position.distanceTo(pos) < FIND_RADIUS)
					collect(c);
			}
			if (oxygen <= 0 && phase === "playing") {
				oxygen = 0;
				endGame("oxygen");
			}
			sub.group.rotation.set(
				-vy * 0.04,
				yaw,
				-inp.turn * 0.18 * Math.min(1, Math.abs(speed) / 8 + 0.3),
			);
		} else {
			// タイトル・終了画面では、その場でふわふわ漂う
			speed *= 0.95;
			vy *= 0.9;
			sub.group.rotation.set(0, yaw, Math.sin(t * 0.7) * 0.05);
		}

		updateJellies(jellies, t);
		document.documentElement.classList.toggle(
			"sk-playing",
			phase === "playing",
		);

		const bob = Math.sin(t * 1.3) * 0.15;
		sub.group.position.set(pos.x, pos.y + bob, pos.z);
		// 無敵時間中は点滅させる
		sub.group.visible = invuln <= 0 || Math.floor(invuln * 12) % 2 === 0;
		sub.propeller.rotation.z += dt * (2 + Math.abs(speed) * 2.2);

		// 泡
		bubbleAcc += dt * (2 + Math.abs(speed) * 2.5);
		while (bubbleAcc > 1) {
			bubbleAcc -= 1;
			const i = bubbleCursor++ % BUBBLES;
			const back = new THREE.Vector3(0, 0, -2.6)
				.applyEuler(sub.group.rotation)
				.add(sub.group.position);
			bubblePos[i * 3] = back.x + (Math.random() - 0.5) * 0.4;
			bubblePos[i * 3 + 1] = back.y + (Math.random() - 0.5) * 0.4;
			bubblePos[i * 3 + 2] = back.z + (Math.random() - 0.5) * 0.4;
			bubbleLife[i] = 2.5;
		}
		for (let i = 0; i < BUBBLES; i++) {
			if (bubbleLife[i] <= 0) continue;
			bubbleLife[i] -= dt;
			bubblePos[i * 3 + 1] += dt * 2.2;
			bubblePos[i * 3] += Math.sin(t * 3 + i) * dt * 0.3;
			if (bubbleLife[i] <= 0) bubblePos[i * 3 + 1] = -9999;
		}
		(bubbleGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

		// 宝箱：ふたを開ける・光の脈動・ソナー反応
		chests.forEach((c, i) => {
			if (c.openT > 0 && c.openT < 1) {
				c.openT = Math.min(1, c.openT + dt * 1.5);
				c.lid.rotation.x = -THREE.MathUtils.smoothstep(c.openT, 0, 1) * 1.9;
			}
			const glowMat = c.glow.material as THREE.SpriteMaterial;
			glowMat.opacity = c.found
				? 0.6 + Math.sin(t * 4) * 0.15
				: 0.45 + Math.sin(t * 2 + i) * 0.12;
			c.pingT = Math.max(0, c.pingT - dt);
			const bm = beacons[i].material as THREE.SpriteMaterial;
			bm.opacity = c.found
				? 0
				: Math.min(1, c.pingT) * (0.65 + Math.sin(t * 10) * 0.25);
		});

		// ソナーの波紋
		if (ringT >= 0) {
			ringT += dt;
			const k = ringT / 1.6;
			ring.scale.setScalar(2 + k * 90);
			(ring.material as THREE.MeshBasicMaterial).opacity = Math.max(
				0,
				0.7 * (1 - k),
			);
			if (k >= 1) ringT = -1;
		}

		// コンパス（探知した宝箱の方角を、艇の正面基準で出す）
		compassT = Math.max(0, compassT - dt);
		if (pingTarget && compassT > 0) {
			const dx = pingTarget.group.position.x - pos.x;
			const dz = pingTarget.group.position.z - pos.z;
			let rel = Math.atan2(dx, dz) - yaw;
			rel = Math.atan2(Math.sin(rel), Math.cos(rel));
			hud.showCompass(
				-rel,
				Math.hypot(dx, dz),
				pingTarget.group.position.y - pos.y,
				compassT,
			);
		} else {
			hud.showCompass(0, 0, 0, 0);
		}

		hud.setOxygen(oxygen / OXYGEN_MAX);
		hud.setHull(hull / HULL_MAX);
		hud.setDepth(310 + (CEILING_Y - pos.y) * 6);
		hud.setSonar(1 - sonarCd / SONAR_COOLDOWN);

		snow.update(dt, pos);

		// カメラ：艇の斜め後ろから追う。タイトル中はゆっくり回り込む
		const camYaw =
			phase === "title" ? yaw + Math.sin(t * 0.15) * 0.9 + 0.5 : yaw;
		const desired = new THREE.Vector3(
			pos.x - Math.sin(camYaw) * 13,
			pos.y + 7,
			pos.z - Math.cos(camYaw) * 13,
		);
		desired.y = Math.max(desired.y, terrainHeight(desired.x, desired.z) + 1.2);
		const follow = 1 - Math.exp(-dt * 4);
		camPos.lerp(desired, camPos.lengthSq() === 0 ? 1 : follow);
		const look = new THREE.Vector3(
			pos.x + Math.sin(yaw) * 12,
			pos.y - 2,
			pos.z + Math.cos(yaw) * 12,
		);
		camLook.lerp(look, camLook.lengthSq() === 0 ? 1 : follow);
		camera.position.copy(camPos);
		camera.lookAt(camLook);
		if (shake > 0) {
			shake = Math.max(0, shake - dt);
			camera.position.x += (Math.random() - 0.5) * shake * 1.2;
			camera.position.y += (Math.random() - 0.5) * shake * 1.2;
		}
	}

	// --- サイズ追従・ループ・一時停止 ---
	const resize = () => {
		const w = root.clientWidth || window.innerWidth;
		const h = root.clientHeight || window.innerHeight;
		renderer.setSize(w, h, false);
		renderer.domElement.style.width = "100%";
		renderer.domElement.style.height = "100%";
		camera.aspect = w / h;
		camera.fov = w / h < 1 ? 75 : 62;
		camera.updateProjectionMatrix();
	};
	const ro = new ResizeObserver(resize);
	ro.observe(root);
	resize();

	let last = performance.now();
	const loop = () => {
		const now = performance.now();
		const dt = Math.min((now - last) / 1000, 0.1);
		last = now;
		update(dt);
		renderer.render(scene, camera);
	};
	renderer.setAnimationLoop(loop);

	const onVisibility = () => {
		if (document.hidden) {
			renderer.setAnimationLoop(null);
			audio?.suspend();
		} else {
			last = performance.now();
			renderer.setAnimationLoop(loop);
			audio?.resume();
		}
	};
	document.addEventListener("visibilitychange", onVisibility);

	resetGame();
	showTitle();

	// 開発サーバーでだけ、動作確認用の操作口を出す（本番ビルドでは消える）
	if (import.meta.env.DEV) {
		Object.assign(window, {
			__shinkai: {
				info: () => ({
					phase,
					found,
					oxygen,
					hull,
					elapsed,
					pos: pos.toArray(),
					yaw,
				}),
				chests: () => chests.map((c) => c.group.position.toArray()),
				spots: () => spots.map((s) => s.kind),
				pillars: () => pillars,
				jellies: () => jellies.map((j) => j.pos.toArray()),
				setYaw: (v: number) => {
					yaw = v;
				},
				setSpeed: (v: number) => {
					speed = v;
				},
				warp: (x: number, y: number, z: number) => pos.set(x, y, z),
				setOxygen: (v: number) => {
					oxygen = v;
				},
			},
		});
	}

	return () => {
		renderer.setAnimationLoop(null);
		document.removeEventListener("visibilitychange", onVisibility);
		ro.disconnect();
		input.dispose();
		hud.dispose();
		audio?.close();
		scene.traverse((obj) => {
			const mesh = obj as THREE.Mesh;
			mesh.geometry?.dispose();
			const mats = Array.isArray(mesh.material)
				? mesh.material
				: mesh.material
					? [mesh.material]
					: [];
			for (const m of mats) m.dispose();
		});
		glowTex.dispose();
		renderer.dispose();
		renderer.domElement.remove();
	};
}
