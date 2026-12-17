// ゲームの状態。index.ts（更新）と render.ts（描画）の両方が読む。

import type { Lane, Side } from "./config";
import { SPEED_START } from "./config";
import type { DeathCause } from "./physics";

export type Phase = "title" | "playing" | "dying" | "over";
/** A = 画面基準（↑ で必ず画面の上へ）, B = 奥行き基準（↑ で必ず奥へ） */
export type ControlMode = "A" | "B";

export type Player = {
	/** 当たり判定に使うレーン。押した瞬間に切り替わる */
	lane: Lane;
	/** レーン移動の見た目: 移動を始めたときの位置（小数）と、進み具合 0〜1 */
	laneFrom: number;
	laneT: number;
	/** 立っている面。反転中は「出発した面」 */
	side: Side;
	flipping: boolean;
	/** 反転の進み具合 0〜1 */
	flipT: number;
	flipTo: Side;
	/** 反転の後半に押されたら、着地と同時にもう一度反転する */
	flipQueued: boolean;
};

export type State = {
	phase: Phase;
	/** 走った距離（m）= 自機の世界での x 座標 */
	dist: number;
	speed: number;
	zone: number;
	/** ゾーン突入の表示の残り時間（秒） */
	zoneBanner: number;
	player: Player;
	/** 環境ゲージ 0〜1（試作では、しんかいの水圧だけ） */
	gauge: number;
	gaugeWarnCooldown: number;
	/** 試作用のスイッチ */
	deep: boolean;
	invincible: boolean;
	control: ControlMode;
	/** ミスしたときの画面の点滅（秒） */
	flash: number;
	/** ミスの原因と、ミスしてからの秒数（やられる演出に使う） */
	deathCause: DeathCause | null;
	deathT: number;
	/** ミスした瞬間の速度。穴に落ちるときは、少しだけ前に進みながら落ちる */
	deathSpeed: number;
	/** ゲームオーバー画面になってからの秒数 */
	overT: number;
	best: number;
	newBest: boolean;
	time: number;
	isTouch: boolean;
	muted: boolean;
	/** HUD と試作用スイッチの表示。URL に ?clean を付けると消える（サムネイル撮影用） */
	showDebug: boolean;
};

export function createPlayer(): Player {
	return {
		lane: 2,
		laneFrom: 2,
		laneT: 1,
		side: "floor",
		flipping: false,
		flipT: 0,
		flipTo: "ceil",
		flipQueued: false,
	};
}

export function resetRun(state: State) {
	state.dist = 0;
	state.speed = SPEED_START;
	state.zone = 0;
	state.zoneBanner = 0;
	state.player = createPlayer();
	state.gauge = 0;
	state.gaugeWarnCooldown = 0;
	state.flash = 0;
	state.overT = 0;
	state.deathCause = null;
	state.deathT = 0;
	state.deathSpeed = 0;
	state.newBest = false;
}
