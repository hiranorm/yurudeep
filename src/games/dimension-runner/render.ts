// 描画。試作なので絵は灰色の箱だけ。奥のレーンから順に重ねて描き、手前の物で奥が隠れるようにする。

import type { Color, KAPLAYCtx } from "kaplay";
import {
	CEIL_Y,
	CELL,
	FLOOR_Y,
	HORIZON_Y,
	LANE_SCALE,
	LANE_SHADE,
	type Lane,
	laneGeom,
	lerp,
	PLAYER_H,
	PLAYER_W,
	PLAYER_X,
	VIEW_H,
	VIEW_W,
	ZONE_LENGTH,
} from "./config";
import type { Obstacle } from "./course";
import { drawPixelText, textWidth } from "./font";
import { TOP } from "./physics";
import type { State } from "./state";

type RGB = [number, number, number];

const PAL = {
	bg: [6, 8, 16] as RGB,
	far: [34, 38, 52] as RGB,
	farLine: [48, 54, 72] as RGB,
	band: [118, 122, 136] as RGB,
	bandEdge: [170, 176, 192] as RGB,
	bandTick: [92, 96, 110] as RGB,
	pit: [2, 2, 6] as RGB,
	spike: [235, 96, 96] as RGB,
	wall: [176, 132, 92] as RGB,
	wallEdge: [110, 78, 52] as RGB,
	air: [240, 204, 72] as RGB,
	player: [120, 226, 255] as RGB,
	playerDark: [16, 30, 48] as RGB,
	deep: [20, 60, 140] as RGB,
};

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

export function laneVisual(state: State) {
	const p = state.player;
	return lerp(p.laneFrom, p.lane, easeOut(Math.min(1, p.laneT)));
}

export function createRenderer(k: KAPLAYCtx) {
	const col = ([r, g, b]: RGB, shade = 1): Color =>
		k.rgb(Math.round(r * shade), Math.round(g * shade), Math.round(b * shade));

	function rect(
		x: number,
		y: number,
		w: number,
		h: number,
		color: Color,
		opacity = 1,
	) {
		if (w <= 0 || h <= 0) return;
		const x0 = Math.round(x);
		const y0 = Math.round(y);
		k.drawRect({
			pos: k.vec2(x0, y0),
			width: Math.round(x + w) - x0,
			height: Math.round(y + h) - y0,
			color,
			opacity,
		});
	}

	const worldToScreen = (state: State, m: number) =>
		PLAYER_X + (m - state.dist) * CELL;

	/** レーン L の床・天井の帯の上端と下端 */
	function bands(lane: Lane) {
		return {
			floorTop: FLOOR_Y[lane],
			floorBottom: lane < 2 ? FLOOR_Y[lane + 1] : VIEW_H,
			ceilTop: lane < 2 ? CEIL_Y[lane + 1] : 0,
			ceilBottom: CEIL_Y[lane],
		};
	}

	function drawFar(state: State) {
		rect(0, 0, VIEW_W, VIEW_H, col(PAL.bg));
		const top = CEIL_Y[0];
		const bottom = FLOOR_Y[0];
		rect(0, top, VIEW_W, bottom - top, col(PAL.far));
		// 奥の壁はゆっくり流して、遠さを出す（遊びに関わるレーンは全部同じ速さ）
		const spacing = 40;
		const offset = (state.dist * CELL * 0.3) % spacing;
		for (let x = -offset; x < VIEW_W; x += spacing) {
			rect(x, top + 6, 1, bottom - top - 12, col(PAL.farLine));
		}
		rect(0, HORIZON_Y, VIEW_W, 1, col(PAL.farLine));
	}

	function drawBands(state: State, lane: Lane) {
		const shade = LANE_SHADE[lane];
		const b = bands(lane);
		const band = col(PAL.band, shade);
		const edge = col(PAL.bandEdge, shade);
		const tick = col(PAL.bandTick, shade);
		rect(0, b.floorTop, VIEW_W, b.floorBottom - b.floorTop, band);
		rect(0, b.ceilTop, VIEW_W, b.ceilBottom - b.ceilTop, band);
		rect(0, b.floorTop, VIEW_W, 1, edge);
		rect(0, b.ceilBottom - 1, VIEW_W, 1, edge);
		// 2m ごとの目盛りで、走っている感じを出す
		const first = Math.floor((state.dist - PLAYER_X / CELL) / 2) * 2;
		for (let m = first; worldToScreen(state, m) < VIEW_W; m += 2) {
			const x = worldToScreen(state, m);
			rect(x, b.floorTop + 2, 1, b.floorBottom - b.floorTop - 3, tick);
			rect(x, b.ceilTop + 1, 1, b.ceilBottom - b.ceilTop - 3, tick);
		}
		if (state.deep) {
			// しんかい: 床側が危ないことを色で示す
			rect(
				0,
				b.floorTop,
				VIEW_W,
				b.floorBottom - b.floorTop,
				col(PAL.deep),
				0.45,
			);
		}
	}

	function drawObstacle(state: State, o: Obstacle) {
		const s = LANE_SCALE[o.lane];
		const shade = LANE_SHADE[o.lane];
		const x0 = worldToScreen(state, o.x);
		const w = o.len * CELL;
		if (x0 > VIEW_W || x0 + w < 0) return;
		const b = bands(o.lane);
		switch (o.kind) {
			case "pit": {
				// 黒い帯ではなく「穴」に見えるように、両側に崖の縁を描く
				const top = o.side === "floor" ? b.floorTop : b.ceilTop;
				const h =
					o.side === "floor"
						? b.floorBottom - b.floorTop
						: b.ceilBottom - b.ceilTop;
				rect(x0, top, w, h, col(PAL.pit));
				const edge = col(PAL.bandEdge, shade);
				rect(x0 - 1, top, 1, h, edge);
				rect(x0 + w, top, 1, h, edge);
				break;
			}
			case "spike": {
				const h = Math.max(3, Math.round(8 * s));
				const c = col(PAL.spike, shade);
				for (let i = 0; i < o.len; i++) {
					const x = Math.round(x0 + i * CELL);
					if (o.side === "floor") {
						const y = b.floorTop;
						k.drawTriangle({
							p1: k.vec2(x, y),
							p2: k.vec2(x + CELL, y),
							p3: k.vec2(x + CELL / 2, y - h),
							color: c,
						});
					} else {
						const y = b.ceilBottom;
						k.drawTriangle({
							p1: k.vec2(x, y),
							p2: k.vec2(x + CELL, y),
							p3: k.vec2(x + CELL / 2, y + h),
							color: c,
						});
					}
				}
				break;
			}
			case "wall": {
				// 帯は「そのレーンの床（天井）の板の手前の面」なので、壁はその奥に立っていて、
				// 上下の端は自分のレーンの帯と、それより手前のレーンの帯に隠れる
				// 壁は不透明。半透明にすると、重なった帯が透けて「柱に帯が残っている」ように見える
				// （手前の壁に隠れた自機は、render の最後に薄く重ねて描く）
				const top = b.ceilBottom;
				const h = b.floorTop - top;
				const edge = col(PAL.wallEdge, shade);
				rect(x0, top, w, h, col(PAL.wall, shade));
				rect(x0, top, 1, h, edge);
				rect(x0 + w - 1, top, 1, h, edge);
				break;
			}
			case "air": {
				const h = Math.round(14 * s);
				// どのレーンに浮いているかがわかるように、そのレーンの床と天井に影を落とす
				const shadowH = Math.max(2, Math.round(3 * s));
				rect(x0 + 2, b.floorTop + 1, w - 4, shadowH, col(PAL.bg), 0.45);
				rect(
					x0 + 2,
					b.ceilBottom - 1 - shadowH,
					w - 4,
					shadowH,
					col(PAL.bg),
					0.45,
				);
				rect(x0 + 1, HORIZON_Y - h / 2, w - 2, h, col(PAL.air, shade));
				rect(x0 + 1, HORIZON_Y - h / 2, w - 2, 1, col(PAL.bg), 0.4);
				break;
			}
		}
	}

	function drawPlayer(state: State) {
		const p = state.player;
		const g = laneGeom(laneVisual(state));
		const w = PLAYER_W * g.scale;
		const h = PLAYER_H * g.scale;
		const floorTop = g.floorY - h;
		const ceilTop = g.ceilY;
		// y（床からの高さ m）を、このレーンの床に立つ位置〜天井に立つ位置のあいだに割り当てる
		let y = lerp(floorTop, ceilTop, p.y / TOP);
		const upsideDown = p.gravity === "ceil";

		// 無敵中は半透明（点滅だと、当たりを確かめたい瞬間に見失う）
		let alpha = state.invincible ? 0.55 : 1;
		// ぶつかった直後のすり抜け中は点滅させる
		if (
			state.invuln > 0 &&
			state.hitStop <= 0 &&
			Math.floor(state.time * 12) % 2 === 0
		) {
			alpha *= 0.25;
		}
		let x = PLAYER_X - w / 2;
		let drawW = w;
		let drawH = h;
		let body = col(PAL.player, g.shade);

		// やられる演出。何に当たったのかが見てわかるように、原因ごとに変える
		if (state.phase === "dying" || state.phase === "over") {
			const t = state.phase === "over" ? 9 : state.deathT;
			const fade = Math.max(0, 1 - Math.max(0, t - 0.45) / 0.4);
			const blink = Math.floor(t * 14) % 2 === 0;
			switch (state.deathCause) {
				case "pit": {
					// 足場がなくなって、重力の向きへ落ちていく（奥のレーンなら手前の床の裏に消える）
					const fall = 0.5 * 900 * t * t;
					y += p.gravity === "floor" ? fall : -fall;
					break;
				}
				case "spike":
				case "air": {
					body = blink ? col(PAL.spike) : col([255, 255, 255]);
					if (t < 0.35) x += blink ? 1 : -1;
					alpha *= fade;
					break;
				}
				case "wall": {
					// 壁にぶつかって押し戻され、つぶれる
					x -= 8 * g.scale * Math.min(1, t / 0.12);
					drawW = w * 0.55;
					x += w - drawW;
					body = blink ? col(PAL.wall) : col([255, 255, 255]);
					alpha *= fade;
					break;
				}
				case "pressure": {
					// 水圧で、床に押しつぶされる
					drawH = h * Math.max(0.3, 1 - t * 2.5);
					drawW = w * Math.min(1.5, 1 + t * 1.5);
					x = PLAYER_X - drawW / 2;
					if (!upsideDown) y += h - drawH;
					body = col(PAL.deep, 1.6);
					alpha *= fade;
					break;
				}
			}
			if (alpha <= 0.01) return;
		}

		const dark = col(PAL.playerDark);
		rect(x, y, drawW, drawH, body, alpha);
		// 目（進む向き＝右側、頭の側）
		const eyeY = upsideDown ? y + drawH - 2 * g.scale - 2 : y + 2;
		rect(x + drawW - 3, eyeY, 2, 2, dark, alpha);
		// 足（立っている面の側）
		const footY = upsideDown ? y : y + drawH - 1;
		rect(x + 1, footY, drawW - 2, 1, dark, alpha);
	}

	/** 障害物の画面上の範囲（やられたときに光らせるのに使う） */
	function obstacleBounds(state: State, o: Obstacle) {
		const s = LANE_SCALE[o.lane];
		const x = worldToScreen(state, o.x);
		const w = o.len * CELL;
		const b = bands(o.lane);
		switch (o.kind) {
			case "wall":
				return { x, y: b.ceilBottom, w, h: b.floorTop - b.ceilBottom };
			case "air": {
				const h = Math.round(14 * s);
				return { x, y: HORIZON_Y - h / 2, w, h };
			}
			case "spike": {
				const h = Math.max(3, Math.round(8 * s));
				return o.side === "floor"
					? { x, y: b.floorTop - h, w, h }
					: { x, y: b.ceilBottom, w, h };
			}
			case "pit":
				return o.side === "floor"
					? { x, y: b.floorTop, w, h: b.floorBottom - b.floorTop }
					: { x, y: b.ceilTop, w, h: b.ceilBottom - b.ceilTop };
		}
	}

	/** やられたら、ぶつかった障害物を点滅する赤い枠で囲む。手前の物に隠れていても見えるように一番上に描く */
	function drawKiller(state: State) {
		const o = state.killer;
		const show =
			state.phase === "dying" || state.phase === "over" || state.hitStop > 0;
		if (!o || !show) return;
		if (Math.floor(state.time * 8) % 2 === 1) return;
		const { x, y, w, h } = obstacleBounds(state, o);
		const red = k.rgb(255, 60, 60);
		rect(x, y, w, h, red, 0.35);
		rect(x - 1, y - 1, w + 2, 1, red);
		rect(x - 1, y + h, w + 2, 1, red);
		rect(x - 1, y - 1, 1, h + 2, red);
		rect(x + w, y - 1, 1, h + 2, red);
	}

	function drawHud(state: State) {
		// ?clean（サムネイル撮影用）のときは、端で切れてしまう文字を出さない
		if (!state.showDebug) return;
		drawPixelText(k, `${Math.floor(state.dist)}M`, 4, 4);
		// 残機を小さな自機の形で並べる
		for (let n = 0; n < state.lives; n++) {
			const x = 4 + n * 6;
			rect(x, 11, 4, 6, col(PAL.player));
			rect(x + 2, 12, 1, 1, col(PAL.playerDark));
		}
		drawPixelText(k, `BEST ${Math.floor(state.best)}M`, VIEW_W - 4, 4, {
			align: "right",
			opacity: 0.8,
		});

		// 次のゾーンまでの進み具合。ゴールが見えると、500m が遠く感じにくい
		{
			const label = `ZONE ${state.zone + 1}`;
			const barW = 60;
			const total = textWidth(label) + 3 + barW;
			const x = Math.round(VIEW_W / 2 - total / 2);
			drawPixelText(k, label, x, 4, { opacity: 0.85 });
			const bx = x + textWidth(label) + 3;
			const progress = (state.dist % ZONE_LENGTH) / ZONE_LENGTH;
			rect(bx, 4, barW, 5, col(PAL.bg), 0.8);
			rect(bx + 1, 5, (barW - 2) * progress, 3, col(PAL.player));
		}

		if (state.deep) {
			const label = "PRESSURE";
			const barW = 40;
			const total = textWidth(label) + 3 + barW;
			const x = Math.round(VIEW_W / 2 - total / 2);
			drawPixelText(k, label, x, 11, { opacity: 0.85 });
			const bx = x + textWidth(label) + 3;
			rect(bx, 11, barW, 5, col(PAL.bg), 0.8);
			const g = state.gauge;
			const c: RGB =
				g < 0.5 ? [90, 220, 140] : g < 0.8 ? [240, 200, 70] : [240, 80, 80];
			rect(bx + 1, 12, (barW - 2) * g, 3, col(c));
		}

		if (state.zoneBanner > 0 && state.phase === "playing") {
			const opacity = Math.min(1, state.zoneBanner / 0.4);
			drawPixelText(k, `ZONE ${state.zone + 1}`, VIEW_W / 2, 70, {
				align: "center",
				scale: 2,
				opacity,
			});
			if (state.oneUp) {
				drawPixelText(k, "1UP!", VIEW_W / 2, 84, {
					align: "center",
					opacity,
					color: [120, 226, 255],
				});
			}
		}

		// 試作用のスイッチの状態（左下の床の帯の上）。開発サーバーでだけ出す
		if (!state.devTools) return;
		const onOff = (b: boolean) => (b ? "ON" : "OFF");
		drawPixelText(
			k,
			`[1]CTRL:${state.control} [2]DEEP:${onOff(state.deep)} [3]INV:${onOff(state.invincible)}`,
			4,
			VIEW_H - 7,
			{ opacity: 0.75, color: [255, 255, 255] },
		);
	}

	function drawOverlay(state: State) {
		if (state.flash > 0)
			rect(
				0,
				0,
				VIEW_W,
				VIEW_H,
				k.rgb(255, 255, 255),
				Math.min(0.6, state.flash * 2),
			);
		if (state.phase === "title") {
			rect(0, 0, VIEW_W, VIEW_H, col(PAL.bg), 0.65);
			drawPixelText(k, "DIMENSION", VIEW_W / 2, 44, {
				align: "center",
				scale: 3,
				color: [120, 226, 255],
			});
			drawPixelText(k, "RUNNER", VIEW_W / 2, 64, {
				align: "center",
				scale: 3,
				color: [240, 204, 72],
			});
			const blink = Math.floor(state.time * 2) % 2 === 0;
			if (blink)
				drawPixelText(
					k,
					state.isTouch ? "TAP TO START" : "PRESS SPACE",
					VIEW_W / 2,
					98,
					{ align: "center" },
				);
			drawPixelText(
				k,
				state.isTouch
					? "L-TAP: JUMP  R-TAP: FLIP  SWIPE: LANE"
					: "SPACE: JUMP  D/F: FLIP  W/S: LANE",
				VIEW_W / 2,
				114,
				{
					align: "center",
					opacity: 0.8,
				},
			);
			if (state.devTools) {
				drawPixelText(k, "PROTOTYPE", VIEW_W / 2, 128, {
					align: "center",
					opacity: 0.5,
				});
			}
		}
		if (state.phase === "over") {
			rect(0, 0, VIEW_W, VIEW_H, col(PAL.bg), Math.min(0.6, state.overT * 1.5));
			drawPixelText(k, "GAME OVER", VIEW_W / 2, 48, {
				align: "center",
				scale: 2,
			});
			const causeText: Record<string, string> = {
				pit: "FELL INTO A HOLE",
				spike: "HIT THE SPIKES",
				wall: "CRASHED INTO A WALL",
				air: "HIT A BLOCK MID-FLIP",
				pressure: "CRUSHED BY WATER PRESSURE",
			};
			if (state.deathCause) {
				drawPixelText(k, causeText[state.deathCause], VIEW_W / 2, 70, {
					align: "center",
					opacity: 0.8,
				});
			}
			drawPixelText(k, `${Math.floor(state.dist)}M`, VIEW_W / 2, 80, {
				align: "center",
				scale: 2,
				color: [240, 204, 72],
			});
			drawPixelText(
				k,
				state.newBest ? "NEW RECORD!" : `BEST ${Math.floor(state.best)}M`,
				VIEW_W / 2,
				98,
				{
					align: "center",
				},
			);
			if (state.overT > 0.6 && Math.floor(state.time * 2) % 2 === 0) {
				drawPixelText(
					k,
					state.isTouch ? "TAP TO RETRY" : "SPACE TO RETRY",
					VIEW_W / 2,
					118,
					{ align: "center" },
				);
			}
		}
	}

	return function render(state: State, obstacles: Obstacle[]) {
		drawFar(state);
		const playerLane = Math.round(laneVisual(state)) as Lane;
		for (const lane of [0, 1, 2] as Lane[]) {
			drawBands(state, lane);
			for (const o of obstacles) if (o.lane === lane) drawObstacle(state, o);
			if (lane === playerLane && state.phase !== "title") drawPlayer(state);
		}
		drawKiller(state);
		drawHud(state);
		drawOverlay(state);
	};
}
