// 3×5 のドット文字。KAPLAY の標準フォントはシステムのフォントでにじむので、8bit らしく自前で描く。
// 1文字は横4px（3px + 字間1px）。英大文字・数字・記号だけ。

import type { KAPLAYCtx } from "kaplay";

// 各文字は5行×3列を上の行からつなげた15文字
const GLYPHS: Record<string, string> = {
	A: ".#.#.#####.##.#",
	B: "##.#.###.#.###.",
	C: ".###..#..#...##",
	D: "##.#.##.##.###.",
	E: "####..##.#..###",
	F: "####..##.#..#..",
	G: ".###..#.##.#.##",
	H: "#.##.#####.##.#",
	I: "###.#..#..#.###",
	J: "..#..#..##.#.#.",
	K: "#.##.###.#.##.#",
	L: "#..#..#..#..###",
	M: "#.########.##.#",
	N: "##.#.##.##.##.#",
	O: ".#.#.##.##.#.#.",
	P: "##.#.###.#..#..",
	Q: ".#.#.##.###..##",
	R: "##.#.###.#.##.#",
	S: ".###...#...###.",
	T: "###.#..#..#..#.",
	U: "#.##.##.##.####",
	V: "#.##.##.##.#.#.",
	W: "#.##.########.#",
	X: "#.##.#.#.#.##.#",
	Y: "#.##.#.#..#..#.",
	Z: "###..#.#.#..###",
	"0": "####.##.##.####",
	"1": ".#.##..#..#.###",
	"2": "##...#.#.#..###",
	"3": "##...#.#...###.",
	"4": "#.##.####..#..#",
	"5": "####..##...###.",
	"6": ".###..####.####",
	"7": "###..#.#..#..#.",
	"8": "####.#####.####",
	"9": "####.####..###.",
	" ": "...............",
	":": "....#.....#....",
	".": ".............#.",
	"/": "..#..#.#.#..#..",
	"-": "......###......",
	"!": ".#..#..#.....#.",
	"?": "##...#.#.....#.",
	"↑": ".#.###.#..#..#.",
	"↓": ".#..#..#.###.#.",
	"+": "....#.###.#....",
	"(": ".#.#..#..#...#.",
	")": ".#...#..#..#.#.",
	">": "#...#...#.#.#..",
	"<": "..#.#.#...#...#",
	"=": "...###...###...",
	"[": "##.#..#..#..##.",
	"]": ".##..#..#..#.##",
};

// 3×5 = 15文字（上の行から順に、左から3文字ずつ）を真偽値の配列にしておく
const BITMAPS: Record<string, boolean[]> = Object.fromEntries(
	Object.entries(GLYPHS).map(([ch, bits]) => [
		ch,
		bits.split("").map((c) => c === "#"),
	]),
);

export type TextOpts = {
	scale?: number;
	color?: [number, number, number];
	opacity?: number;
	align?: "left" | "center" | "right";
};

export function textWidth(text: string, scale = 1) {
	return (text.length * 4 - 1) * scale;
}

export function drawPixelText(
	k: KAPLAYCtx,
	text: string,
	x: number,
	y: number,
	opts: TextOpts = {},
) {
	const scale = opts.scale ?? 1;
	const [r, g, b] = opts.color ?? [230, 240, 255];
	const color = k.rgb(r, g, b);
	const opacity = opts.opacity ?? 1;
	const w = textWidth(text, scale);
	let cx = Math.round(
		opts.align === "center" ? x - w / 2 : opts.align === "right" ? x - w : x,
	);
	const cy = Math.round(y);
	for (const ch of text.toUpperCase()) {
		const bmp = BITMAPS[ch] ?? BITMAPS["?"];
		for (let i = 0; i < 15; i++) {
			if (!bmp[i]) continue;
			k.drawRect({
				pos: k.vec2(cx + (i % 3) * scale, cy + Math.floor(i / 3) * scale),
				width: scale,
				height: scale,
				color,
				opacity,
			});
		}
		cx += 4 * scale;
	}
}
