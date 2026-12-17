// ゲームの状態。index.ts（更新）と render.ts（描画）の両方が読む。

import { LIVES_START, SPEED_START } from "./config";
import type { Obstacle } from "./course";
import { type Body, createBody, type DeathCause } from "./physics";

export type Phase = "title" | "playing" | "dying" | "over";
/** A = 画面基準（↑ で必ず画面の上へ）, B = 奥行き基準（↑ で必ず奥へ） */
export type ControlMode = "A" | "B";

/** 自機。縦の動き（Body）に、レーン移動の見た目とジャンプの先行入力を足したもの */
export type Player = Body & {
	/** レーン移動の見た目: 移動を始めたときの位置（小数）と、進み具合 0〜1。判定の lane は押した瞬間に切り替わる */
	laneFrom: number;
	laneT: number;
	/** 着地の直前に押されたジャンプを、着地した瞬間に出すための残り時間（秒） */
	jumpBuffer: number;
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
	/** 残機（自機を含む）。0 になったらゲームオーバー */
	lives: number;
	/** ぶつかった直後の、世界が止まっている残り時間（秒） */
	hitStop: number;
	/** ぶつかったあと、すり抜けられる残り時間（秒） */
	invuln: number;
	/** ゾーンが変わって1機ふえたことを表示する */
	oneUp: boolean;
	/** ミスの原因と、ミスしてからの秒数（やられる演出に使う） */
	deathCause: DeathCause | null;
	/** ミスの原因になった障害物（やられたときに光らせる） */
	killer: Obstacle | null;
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
	/** 試作用のスイッチ（操作方式・水圧・無敵）とその表示を出すか。開発サーバーでだけ true */
	devTools: boolean;
};

export function createPlayer(): Player {
	return { ...createBody(), laneFrom: 2, laneT: 1, jumpBuffer: 0 };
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
	state.lives = LIVES_START;
	state.hitStop = 0;
	state.invuln = 0;
	state.oneUp = false;
	state.deathCause = null;
	state.killer = null;
	state.deathT = 0;
	state.deathSpeed = 0;
	state.newBest = false;
}
