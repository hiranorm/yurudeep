// キーボードとタッチを、同じ「操作イベント」の列にまとめる。
// タッチ: 左半分のタップ = ジャンプ、右半分のタップ = 反転、上下スワイプ = レーン移動。指を離さずに続けてスワイプすれば2段動ける。

export type Action =
	| "flip"
	| "jump"
	| "up"
	| "down"
	| "toggleControl"
	| "toggleDeep"
	| "toggleInvincible"
	| "toggleMute";

const KEYMAP: Record<string, Action> = {
	// 左手で W/S（レーン）・D か F（反転）・Space（ジャンプ）を押せる配置。D は Dimension、F は Flip
	Space: "jump",
	KeyZ: "jump",
	KeyK: "jump",
	Enter: "jump",
	KeyD: "flip",
	KeyF: "flip",
	KeyX: "flip",
	KeyJ: "flip",
	ArrowUp: "up",
	KeyW: "up",
	ArrowDown: "down",
	KeyS: "down",
	Digit1: "toggleControl",
	// 試作用のスイッチは数字キーに置く（J/K の隣の I だと、遊んでいる最中に押してしまう）
	Digit2: "toggleDeep",
	Digit3: "toggleInvincible",
	KeyM: "toggleMute",
};

/** スワイプとみなす縦の移動量（CSS px）。画面の高さに対する割合と、最低値の大きいほう */
const SWIPE_RATIO = 0.06;
const SWIPE_MIN = 18;

export function createInput(
	target: HTMLElement,
	onAction: (action: Action) => void,
) {
	const onKeyDown = (e: KeyboardEvent) => {
		const action = KEYMAP[e.code];
		if (!action) return;
		e.preventDefault();
		if (e.repeat) return;
		onAction(action);
	};

	let pointerId: number | null = null;
	let startY = 0;
	let swiped = false;

	const onPointerDown = (e: PointerEvent) => {
		if (pointerId !== null) return;
		pointerId = e.pointerId;
		startY = e.clientY;
		swiped = false;
		target.setPointerCapture?.(e.pointerId);
	};
	const onPointerMove = (e: PointerEvent) => {
		if (e.pointerId !== pointerId) return;
		const threshold = Math.max(SWIPE_MIN, window.innerHeight * SWIPE_RATIO);
		const dy = e.clientY - startY;
		if (Math.abs(dy) >= threshold) {
			onAction(dy < 0 ? "up" : "down");
			swiped = true;
			startY = e.clientY; // そのまま続けて動かせば、もう1段
		}
	};
	const onPointerUp = (e: PointerEvent) => {
		if (e.pointerId !== pointerId) return;
		pointerId = null;
		// タップは画面の左半分でジャンプ、右半分で反転
		if (!swiped) onAction(e.clientX < window.innerWidth / 2 ? "jump" : "flip");
	};
	const onPointerCancel = (e: PointerEvent) => {
		if (e.pointerId === pointerId) pointerId = null;
	};

	window.addEventListener("keydown", onKeyDown);
	target.addEventListener("pointerdown", onPointerDown);
	target.addEventListener("pointermove", onPointerMove);
	target.addEventListener("pointerup", onPointerUp);
	target.addEventListener("pointercancel", onPointerCancel);

	return () => {
		window.removeEventListener("keydown", onKeyDown);
		target.removeEventListener("pointerdown", onPointerDown);
		target.removeEventListener("pointermove", onPointerMove);
		target.removeEventListener("pointerup", onPointerUp);
		target.removeEventListener("pointercancel", onPointerCancel);
	};
}
