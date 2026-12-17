// zzfx には型定義が同梱されていないので、使うぶんだけ宣言する
declare module "zzfx" {
	export function zzfx(
		...parameters: (number | undefined)[]
	): AudioBufferSourceNode;
	export const ZZFX: {
		volume: number;
		audioContext: AudioContext;
	};
}
