// 画面の寸法・レーンの見た目・ゲームの調整値をまとめて置く。
// 内部解像度 320×180 で描き、KAPLAY が整数倍に近い形で拡大する。

export const VIEW_W = 320;
export const VIEW_H = 180;

/** 自機の中心の画面 x 座標（固定）。世界のほうが左へ流れる */
export const PLAYER_X = 72;
/** 1m（コースの1マス）あたりの画面上の幅。レーンによらず同じ（横方向には遠近をつけない） */
export const CELL = 12;

export type Side = "floor" | "ceil";
/** 0 = 奥, 1 = 中, 2 = 手前 */
export type Lane = 0 | 1 | 2;

// 縦方向だけの遠近。奥のレーンほど画面の中央に寄り、小さく、暗い
export const LANE_SCALE = [0.6, 0.8, 1.0];
export const LANE_SHADE = [0.5, 0.72, 1.0];
/** 床の表面の y（上下対称で、天井の表面は VIEW_H - FLOOR_Y） */
export const FLOOR_Y = [124, 142, 162];
export const CEIL_Y = FLOOR_Y.map((y) => VIEW_H - y);
export const HORIZON_Y = VIEW_H / 2;

/** 自機の大きさ（手前レーンでの値。奥ではスケールがかかる） */
export const PLAYER_W = 8;
export const PLAYER_H = 12;
/** 当たり判定の幅（m）。見た目より少し細くして、ぎりぎりを許す */
export const PLAYER_HIT_HALF = 0.3;

// --- 動きの調整値（試作で詰める） ---
/** 重力反転で床から天井まで移るのにかかる秒数 */
export const FLIP_TIME = 0.26;
/** レーンを1段移るのにかかる秒数（見た目だけ。判定は押した瞬間に切り替わる） */
export const LANE_TIME = 0.1;
/** 空中障害物に当たるのは、反転の進み具合がこの範囲にあるときだけ */
export const AIR_HIT_FROM = 0.25;
export const AIR_HIT_TO = 0.75;

// --- 速度とゾーン ---
export const ZONE_LENGTH = 500;
export const SPEED_START = 7; // m/s
export const SPEED_STEP = 1; // ゾーンが変わるたびに上がる
export const SPEED_MAX = 16;

// --- 環境ゲージ（しんかいの水圧） ---
/** 危ない場所にいると、この秒数で満タンになる */
export const GAUGE_FILL_TIME = 2.0;
/** 安全な場所にいると、この秒数で空になる */
export const GAUGE_DRAIN_TIME = 1.5;

export const BEST_KEY = "yurudeep-games:dimension-runner:best";
export const CONTROL_KEY = "yurudeep-games:dimension-runner:control";
/** 音は最初オフ。オンにしたときだけ "on" を保存して、次回もオンで始める */
export const SOUND_KEY = "yurudeep-games:dimension-runner:sound";

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 連続値のレーン（0〜2 の小数）での見た目。レーン移動の途中を補間するのに使う */
export function laneGeom(laneF: number) {
	const i = Math.min(1, Math.floor(laneF));
	const t = laneF - i;
	return {
		scale: lerp(LANE_SCALE[i], LANE_SCALE[i + 1], t),
		shade: lerp(LANE_SHADE[i], LANE_SHADE[i + 1], t),
		floorY: lerp(FLOOR_Y[i], FLOOR_Y[i + 1], t),
		ceilY: lerp(CEIL_Y[i], CEIL_Y[i + 1], t),
	};
}

export function speedForZone(zone: number) {
	return Math.min(SPEED_MAX, SPEED_START + zone * SPEED_STEP);
}
