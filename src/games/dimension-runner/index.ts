// でぃめんしょん ランナー（試作）
// 3レーン × 床・天井 = 6つの立ち位置を、重力反転とレーン移動で行き来しながら走り続ける。

import kaplay from "kaplay";
import type { GameContext } from "../types";
import {
	BEST_KEY,
	CONTROL_KEY,
	GAUGE_DRAIN_TIME,
	GAUGE_FILL_TIME,
	HIT_STOP,
	INVULN_TIME,
	LANE_TIME,
	type Lane,
	LIVES_MAX,
	SOUND_KEY,
	speedAt,
	VIEW_H,
	VIEW_W,
	ZONE_DECEL,
	ZONE_LENGTH,
} from "./config";
import { createCourse, createRng, type Obstacle } from "./course";
import { type Action, createInput } from "./input";
import {
	canFlip,
	canJump,
	type DeathCause,
	flip,
	hitObstacle,
	inDeepDanger,
	jump,
	stepBody,
	TOP,
} from "./physics";
import { createRenderer, laneVisual } from "./render";
import { createSfx } from "./sfx";
import { type ControlMode, createPlayer, resetRun, type State } from "./state";

/** 試作用のスイッチと、その表示を使えるか。公開版（本番ビルド）では使えない */
const DEV_TOOLS = import.meta.env.DEV;

function readNumber(key: string) {
	try {
		return Number(localStorage.getItem(key)) || 0;
	} catch {
		return 0;
	}
}
function write(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		// プライベートモードなどで保存できなくても遊べるようにする
	}
}

export function mount({ root, isTouch }: GameContext) {
	const canvas = document.createElement("canvas");
	canvas.style.display = "block";
	root.appendChild(canvas);

	const k = kaplay({
		width: VIEW_W,
		height: VIEW_H,
		canvas,
		stretch: true,
		letterbox: true,
		crisp: true,
		texFilter: "nearest",
		global: false,
		debug: false,
		focus: false,
		loadingScreen: false,
		background: [0, 0, 0],
	});

	let soundOn = false;
	try {
		soundOn = localStorage.getItem(SOUND_KEY) === "on";
	} catch {
		// 読めなければオフのまま
	}
	const sfx = createSfx(!soundOn);

	// 音のオン・オフ。タッチ端末には M キーがないので、画面の右下にボタンを置く
	const soundButton = document.createElement("button");
	soundButton.type = "button";
	soundButton.style.cssText =
		"position:absolute;right:10px;bottom:10px;z-index:2;padding:4px 8px;font:bold 11px/1 ui-monospace,monospace;letter-spacing:0.05em;color:#e6f1ff;background:rgba(6,8,16,0.7);border:1px solid rgba(230,241,255,0.35);border-radius:4px;cursor:pointer;";
	const updateSoundButton = () => {
		soundButton.textContent = sfx.muted ? "SOUND: OFF" : "SOUND: ON";
		soundButton.setAttribute("aria-pressed", String(!sfx.muted));
	};
	updateSoundButton();
	// ボタンを押したときに、画面タップ（反転）として拾われないようにする
	for (const type of ["pointerdown", "pointerup"] as const) {
		soundButton.addEventListener(type, (e) => e.stopPropagation());
	}
	soundButton.tabIndex = -1; // フォーカスが残ると、Space で反転と同時にボタンも押されてしまう
	soundButton.addEventListener("click", () => {
		onAction("toggleMute");
		soundButton.blur();
	});
	root.appendChild(soundButton);
	const render = createRenderer(k);
	let savedControl: ControlMode = "A";
	try {
		// 操作方式 B は試作で比べるためのもの。公開版では A（画面基準）に固定する
		if (DEV_TOOLS && localStorage.getItem(CONTROL_KEY) === "B")
			savedControl = "B";
	} catch {
		// 読めなければ A のまま
	}

	const state: State = {
		phase: "title",
		dist: 0,
		speed: 0,
		zone: 0,
		zoneBanner: 0,
		player: createPlayer(),
		gauge: 0,
		gaugeWarnCooldown: 0,
		deep: false,
		invincible: false,
		control: savedControl,
		flash: 0,
		lives: 0,
		hitStop: 0,
		invuln: 0,
		oneUp: false,
		deathCause: null,
		killer: null,
		deathT: 0,
		deathSpeed: 0,
		overT: 0,
		best: readNumber(BEST_KEY),
		newBest: false,
		time: 0,
		isTouch,
		muted: sfx.muted,
		showDebug: !new URLSearchParams(location.search).has("clean"),
		// ?shot は記事用のスクリーンショット撮影用。HUD は残し、試作用の表示だけ消す
		devTools: DEV_TOOLS && !new URLSearchParams(location.search).has("shot"),
	};
	resetRun(state);
	let course = createCourse(createRng(Date.now()));

	function startRun() {
		resetRun(state);
		course = createCourse(createRng(Date.now()));
		state.phase = "playing";
		sfx.play("start");
	}

	/** ジャンプの先行入力を受け付ける時間（秒）。着地の少し前に押しても跳べるように */
	const JUMP_BUFFER = 0.12;

	function doFlip() {
		const p = state.player;
		if (!canFlip(p)) return;
		flip(p);
		sfx.play(p.gravity === "ceil" ? "flip" : "flipDown");
	}

	function doJump() {
		const p = state.player;
		if (!canJump(p)) {
			p.jumpBuffer = JUMP_BUFFER;
			return;
		}
		p.jumpBuffer = 0;
		jump(p);
		sfx.play("jump");
	}

	function moveLane(dir: "up" | "down") {
		const p = state.player;
		// 操作の向きは、いま画面で床寄り・天井寄りのどちらにいるかで決める（反転した直後はまだ床寄りに見える）
		const side = p.y < TOP / 2 ? "floor" : "ceil";
		// 床では画面の上 = 奥（レーン番号が減る）。天井では画面の上 = 手前
		const upDelta = state.control === "A" ? (side === "floor" ? -1 : 1) : -1;
		const delta = dir === "up" ? upDelta : -upDelta;
		const next = p.lane + delta;
		if (next < 0 || next > 2) {
			sfx.play("bump");
			return;
		}
		p.laneFrom = laneVisual(state);
		p.laneT = 0;
		p.lane = next as Lane;
		sfx.play("lane");
	}

	function onAction(action: Action) {
		sfx.unlock();
		// 試作用のスイッチ（1・2・3 キー）は開発サーバーでだけ効く
		const devOnly =
			action === "toggleControl" ||
			action === "toggleDeep" ||
			action === "toggleInvincible";
		if (devOnly && !DEV_TOOLS) return;
		switch (action) {
			case "toggleControl":
				state.control = state.control === "A" ? "B" : "A";
				write(CONTROL_KEY, state.control);
				return;
			case "toggleDeep":
				state.deep = !state.deep;
				state.gauge = 0;
				return;
			case "toggleInvincible":
				state.invincible = !state.invincible;
				return;
			case "toggleMute":
				state.muted = sfx.toggleMute();
				write(SOUND_KEY, state.muted ? "off" : "on");
				updateSoundButton();
				if (!state.muted) sfx.play("lane");
				return;
		}
		const start = action === "flip" || action === "jump";
		if (state.phase === "title") {
			if (start) startRun();
			return;
		}
		if (state.phase === "over") {
			if (start && state.overT > 0.6) startRun();
			return;
		}
		if (state.phase !== "playing") return;
		if (action === "flip") doFlip();
		else if (action === "jump") doJump();
		else moveLane(action);
	}

	/** やられる演出の長さ（秒）。この後ゲームオーバー画面になる */
	const DYING_TIME = 0.9;

	function miss(cause: DeathCause, killer: Obstacle | null = null) {
		if (state.invuln > 0) return;
		state.flash = cause === "pit" ? 0 : 0.25;
		if (cause === "pressure") state.gauge = 0;
		if (state.invincible) return;
		state.lives--;
		if (state.lives > 0) {
			// まだ残機がある: 一瞬止めて当たった物を見せ、しばらくすり抜けられる状態で走り続ける
			sfx.play("miss");
			state.killer = killer;
			state.hitStop = HIT_STOP;
			state.invuln = HIT_STOP + INVULN_TIME;
			state.player.laneT = 1;
			return;
		}
		sfx.play(cause === "pit" ? "fall" : "miss");
		state.phase = "dying";
		// レーン移動の途中で死んだら、判定に使ったレーンの位置に自機を描く（見た目が移動前のレーンに残らないように）
		state.player.laneT = 1;
		state.deathCause = cause;
		state.killer = killer;
		state.deathT = 0;
		state.deathSpeed = state.speed;
		if (state.dist > state.best) {
			state.best = state.dist;
			state.newBest = true;
			write(BEST_KEY, String(Math.floor(state.best)));
		}
	}

	/** 開発中だけ使う一時停止（スクリーンショット撮影用。コンソールの __dimension.freeze から切り替える） */
	let devFreeze = false;

	function update(dt: number) {
		if (devFreeze) return;
		state.time += dt;
		state.flash = Math.max(0, state.flash - dt);
		if (state.phase === "over") {
			state.overT += dt;
			return;
		}
		if (state.phase === "dying") {
			state.deathT += dt;
			// 穴に落ちるときだけ、勢いで少し前に進みながら落ちる
			if (state.deathCause === "pit") {
				state.dist += state.deathSpeed * Math.max(0, 1 - state.deathT * 3) * dt;
			}
			if (state.deathT >= DYING_TIME) {
				state.phase = "over";
				state.overT = 0;
			}
			return;
		}
		if (state.phase !== "playing") return;

		// ぶつかった直後は世界を止める（当たった物を光らせて見せる）
		if (state.hitStop > 0) {
			state.hitStop -= dt;
			return;
		}
		state.invuln = Math.max(0, state.invuln - dt);
		if (state.invuln === 0) state.killer = null;

		const p = state.player;
		state.dist += state.speed * dt;
		// ゾーンの中では目標速度にそのまま合わせる。次のゾーンで目標が下がったときだけ、なめらかに減速する
		const target = speedAt(state.dist);
		state.speed =
			state.speed > target
				? Math.max(target, state.speed - ZONE_DECEL * dt)
				: target;

		const zone = Math.floor(state.dist / ZONE_LENGTH);
		if (zone !== state.zone) {
			state.zone = zone;
			state.zoneBanner = 2;
			// ゾーンを越えたごほうびに1機ふやす
			state.oneUp = state.lives < LIVES_MAX;
			state.lives = Math.min(LIVES_MAX, state.lives + 1);
			sfx.play("zone");
		}
		state.zoneBanner = Math.max(0, state.zoneBanner - dt);

		if (p.laneT < 1) p.laneT = Math.min(1, p.laneT + dt / LANE_TIME);
		stepBody(p, dt);
		if (p.jumpBuffer > 0) {
			p.jumpBuffer -= dt;
			if (p.grounded) doJump();
		}

		course.ensure(state.dist + 40, {
			distance: state.dist,
			speed: state.speed,
			deep: state.deep,
		});
		course.prune(state.dist - 10);

		if (state.deep) {
			// ぶつかった直後のすり抜け中は、水圧もかからない
			const danger = inDeepDanger(p) && state.invuln === 0;
			state.gauge += danger ? dt / GAUGE_FILL_TIME : -dt / GAUGE_DRAIN_TIME;
			state.gauge = Math.min(1, Math.max(0, state.gauge));
			state.gaugeWarnCooldown -= dt;
			if (danger && state.gauge > 0.6 && state.gaugeWarnCooldown <= 0) {
				sfx.play("warn");
				state.gaugeWarnCooldown = 0.22;
			}
			if (state.gauge >= 1) {
				miss("pressure");
				return;
			}
		}

		if (state.invuln === 0) {
			const killer = hitObstacle(p, state.dist, course.obstacles);
			if (killer) miss(killer.kind, killer);
		}
	}

	k.onUpdate(() => update(Math.min(k.dt(), 1 / 30)));
	k.onDraw(() => render(state, course.obstacles));

	const disposeInput = createInput(root, onAction);

	// 開発中だけ、ブラウザのコンソールから状態を覗けるようにする
	if (import.meta.env.DEV) {
		(window as unknown as { __dimension: unknown }).__dimension = {
			state,
			course: () => course,
			freeze: (on: boolean) => {
				devFreeze = on;
			},
		};
	}

	return () => {
		disposeInput();
		k.quit();
		canvas.remove();
		soundButton.remove();
	};
}
