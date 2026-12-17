// 縦の動き（重力・ジャンプ・反転）と当たり判定。ゲーム本体と、コースが抜けられるかを確かめるスクリプトの両方から使う。
//
// 縦の座標はレーンによらず m 単位で持つ。0 = 床の表面、ROOM_H = 天井の表面。
// y は自機の「床側の端」の高さで、0（床に立つ）〜 TOP（天井に立つ）の範囲を動く。
// 重力は床向きか天井向きのどちらか。反転すると向きが変わり、反対の面へ落ちていく。

import { PLAYER_HIT_HALF, type Side } from "./config";
import type { Obstacle } from "./course";

/** 部屋（床から天井まで）の高さ（m）。手前のレーンでは 1m = 12px で、横の CELL と同じ */
export const ROOM_H = 12;
/** 自機の背の高さ（m） */
export const PLAYER_SIZE = 1;
/** 天井に立ったときの y */
export const TOP = ROOM_H - PLAYER_SIZE;

// --- 調整値（試作で詰める） ---
/** 重力加速度（m/s²）。ジャンプが長く飛べるように弱めにして、反転の速さは FLIP_KICK で補う */
export const GRAVITY = 120;
/** 地面から反転したときに、反対の面へ向けて最初に与える速さ（m/s）。これで反対の面まで約0.3秒 */
export const FLIP_KICK = 15;
/** ジャンプ1回の高さ（m）。二段で約2倍。滞空は1回で約0.45秒、二段で約0.75秒 */
export const JUMP_HEIGHT = 3;
export const JUMP_V = Math.sqrt(2 * GRAVITY * JUMP_HEIGHT);
/** ジャンプの回数（地上で1回 + 空中で1回） */
export const MAX_JUMPS = 2;
/** 空中で反転できる回数（着地で戻る） */
export const MAX_AIR_FLIPS = 1;

/** トゲの高さ（m）。面からこれより近いと刺さる */
const SPIKE_H = 0.6;
/** トゲの判定を両端でこれだけ縮める（m）。ぎりぎりを許す */
const SURFACE_MARGIN = 0.12;
/** 空中ブロックの縦の半分の大きさ（m）。部屋の真ん中に浮いている */
export const AIR_HALF = 0.58;

export type Body = {
	lane: 0 | 1 | 2;
	/** 重力の向き。"floor" = 床へ落ちる、"ceil" = 天井へ落ちる */
	gravity: Side;
	y: number;
	/** 縦の速さ（m/s）。+ が天井向き */
	vy: number;
	/** 重力の向いている面に立っている */
	grounded: boolean;
	jumpsLeft: number;
	airFlipsLeft: number;
};

export function createBody(): Body {
	return {
		lane: 2,
		gravity: "floor",
		y: 0,
		vy: 0,
		grounded: true,
		jumpsLeft: MAX_JUMPS,
		airFlipsLeft: MAX_AIR_FLIPS,
	};
}

const away = (gravity: Side) => (gravity === "floor" ? 1 : -1);

export function canFlip(b: Body) {
	return b.grounded || b.airFlipsLeft > 0;
}

/** 重力の向きを変える。地上からなら反対の面へ蹴り出し、空中なら今の速さのまま向きだけ変わる */
export function flip(b: Body) {
	if (b.grounded) {
		b.grounded = false;
		// 反転で地面を離れたら、空中ジャンプの1回だけ残す
		b.jumpsLeft = MAX_JUMPS - 1;
		b.vy = away(b.gravity) * FLIP_KICK;
	} else {
		b.airFlipsLeft--;
	}
	b.gravity = b.gravity === "floor" ? "ceil" : "floor";
}

export function canJump(b: Body) {
	return b.jumpsLeft > 0;
}

/** 立っている面（重力の向いている面）から離れる向きに跳ぶ。空中なら二段目 */
export function jump(b: Body) {
	b.vy = away(b.gravity) * JUMP_V;
	b.jumpsLeft = b.grounded ? MAX_JUMPS - 1 : b.jumpsLeft - 1;
	b.grounded = false;
}

function land(b: Body, y: number) {
	b.y = y;
	b.vy = 0;
	b.grounded = true;
	b.jumpsLeft = MAX_JUMPS;
	b.airFlipsLeft = MAX_AIR_FLIPS;
}

/** dt 秒ぶん縦の動きを進める */
export function stepBody(b: Body, dt: number) {
	if (b.grounded) return;
	b.vy += (b.gravity === "floor" ? -GRAVITY : GRAVITY) * dt;
	b.y += b.vy * dt;
	if (b.gravity === "floor") {
		if (b.y <= 0) land(b, 0);
		else if (b.y > TOP) {
			// 跳びすぎて天井に頭をぶつけた
			b.y = TOP;
			b.vy = Math.min(0, b.vy);
		}
	} else {
		if (b.y >= TOP) land(b, TOP);
		else if (b.y < 0) {
			b.y = 0;
			b.vy = Math.max(0, b.vy);
		}
	}
}

/** ミスの原因。pressure は環境ゲージが満タンになったとき */
export type DeathCause = "pit" | "spike" | "wall" | "air" | "pressure";

/** 当たった障害物を返す。当たっていなければ null */
export function hitObstacle(
	b: Body,
	dist: number,
	obstacles: readonly Obstacle[],
): Obstacle | null {
	const x0 = dist - PLAYER_HIT_HALF;
	const x1 = dist + PLAYER_HIT_HALF;
	for (const o of obstacles) {
		if (o.lane !== b.lane) continue;
		if (o.kind === "pit") {
			// 穴は「体の真ん中が縁を越えたとき、その面に立っていたら落ちる」。跳んでいれば越えられる
			if (dist < o.x || dist > o.x + o.len) continue;
			if (b.grounded && b.gravity === o.side) return o;
			continue;
		}
		let a = o.x;
		let e = o.x + o.len;
		if (o.kind === "spike") {
			a += SURFACE_MARGIN;
			e -= SURFACE_MARGIN;
		}
		if (e <= x0 || a >= x1) continue;
		switch (o.kind) {
			case "wall":
				return o;
			case "spike": {
				// トゲのある面からの距離。跳んで（反転して）離れていれば刺さらない
				const gap = o.side === "floor" ? b.y : TOP - b.y;
				if (gap < SPIKE_H) return o;
				break;
			}
			case "air": {
				const lo = ROOM_H / 2 - AIR_HALF;
				const hi = ROOM_H / 2 + AIR_HALF;
				if (b.y < hi && b.y + PLAYER_SIZE > lo) return o;
				break;
			}
		}
	}
	return null;
}

/** しんかいの水圧がかかる場所にいるか（床に立っている） */
export function inDeepDanger(b: Body) {
	return b.grounded && b.gravity === "floor";
}
