// 効果音（ZzFX）。音ファイルを持たず、数値の並びから毎回合成する。
// パラメータの並び: volume, randomness, frequency, attack, sustain, release, shape, shapeCurve, slide, deltaSlide,
//                  pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay, sustainVolume, decay, tremolo

import { ZZFX, zzfx } from "zzfx";

const SOUNDS = {
	flip: [0.6, 0, 260, 0.01, 0.04, 0.12, 2, 1.6, 18],
	flipDown: [0.6, 0, 420, 0.01, 0.04, 0.12, 2, 1.6, -18],
	jump: [0.5, 0, 330, 0.01, 0.03, 0.1, 2, 1.8, 14],
	lane: [0.35, 0, 700, 0, 0.02, 0.05, 2, 2, 0, 0, 200, 0.02],
	bump: [0.4, 0, 120, 0, 0.02, 0.06, 2, 1],
	miss: [0.9, 0.05, 180, 0.01, 0.15, 0.45, 4, 1.2, -6, 0, 0, 0, 0, 0.6],
	fall: [0.7, 0, 520, 0.01, 0.1, 0.6, 2, 1.2, -6, 0, 0, 0, 0.08],
	zone: [0.6, 0, 520, 0.01, 0.12, 0.2, 2, 1.4, 0, 0, 260, 0.08, 0.16],
	warn: [0.3, 0, 980, 0, 0.02, 0.03, 2, 2],
	start: [0.5, 0, 340, 0.01, 0.08, 0.2, 2, 1.5, 0, 0, 340, 0.06],
} satisfies Record<string, number[]>;

export type SoundName = keyof typeof SOUNDS;

export function createSfx(initialMuted: boolean) {
	let muted = initialMuted;
	ZZFX.volume = 0.25;
	return {
		play(name: SoundName) {
			if (muted) return;
			try {
				zzfx(...SOUNDS[name]);
			} catch {
				// 音が鳴らない環境でもゲームは止めない
			}
		},
		/** ブラウザはユーザー操作があるまで音を止めているので、最初の入力で再開させる */
		unlock() {
			if (ZZFX.audioContext.state === "suspended") ZZFX.audioContext.resume();
		},
		toggleMute() {
			muted = !muted;
			return muted;
		},
		get muted() {
			return muted;
		},
	};
}
