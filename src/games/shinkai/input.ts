/** キーボードとタッチ操作を、同じ「入力の状態」にまとめる */
export type InputState = {
	/** 前後 -1..1（前が +） */
	forward: number;
	/** 旋回 -1..1（左が +） */
	turn: number;
	/** 上下 -1..1（上が +） */
	rise: number;
	/** このフレームでソナーが押されたか（読んだら false に戻す） */
	sonar: boolean;
};

const KEYMAP: Record<string, keyof typeof keyState> = {
	KeyW: "up",
	ArrowUp: "up",
	KeyS: "down",
	ArrowDown: "down",
	KeyA: "left",
	ArrowLeft: "left",
	KeyD: "right",
	ArrowRight: "right",
	KeyE: "rise",
	ShiftLeft: "rise",
	ShiftRight: "rise",
	KeyQ: "sink",
	KeyZ: "sink",
};
const keyState = {
	up: false,
	down: false,
	left: false,
	right: false,
	rise: false,
	sink: false,
};

export function createInput(root: HTMLElement, isTouch: boolean) {
	const state: InputState = { forward: 0, turn: 0, rise: 0, sonar: false };
	const keys = { ...keyState };
	const stick = { x: 0, y: 0 };
	const touchRise = { up: false, down: false };

	const onKey = (down: boolean) => (e: KeyboardEvent) => {
		if (e.code === "Space") {
			if (down && !e.repeat) state.sonar = true;
			e.preventDefault();
			return;
		}
		const k = KEYMAP[e.code];
		if (!k) return;
		keys[k] = down;
		e.preventDefault();
	};
	const keydown = onKey(true);
	const keyup = onKey(false);
	// iframe からフォーカスが外れたらキーが押しっぱなしにならないよう全部離す
	const blur = () => {
		for (const k of Object.keys(keys) as (keyof typeof keys)[]) keys[k] = false;
	};
	window.addEventListener("keydown", keydown);
	window.addEventListener("keyup", keyup);
	window.addEventListener("blur", blur);

	const cleanups: (() => void)[] = [];

	if (isTouch) {
		const pad = document.createElement("div");
		pad.className = "sk-touch";
		pad.innerHTML = `
			<div class="sk-stick"><div class="sk-knob"></div></div>
			<div class="sk-buttons">
				<button type="button" data-act="up">▲</button>
				<button type="button" data-act="sonar" class="sk-sonar">SONAR</button>
				<button type="button" data-act="down">▼</button>
			</div>`;
		root.appendChild(pad);
		const stickEl = pad.querySelector(".sk-stick") as HTMLElement;
		const knob = pad.querySelector(".sk-knob") as HTMLElement;
		let stickId: number | null = null;

		const moveStick = (e: PointerEvent) => {
			const r = stickEl.getBoundingClientRect();
			const radius = r.width / 2;
			let dx = (e.clientX - (r.left + radius)) / radius;
			let dy = (e.clientY - (r.top + radius)) / radius;
			const len = Math.hypot(dx, dy);
			if (len > 1) {
				dx /= len;
				dy /= len;
			}
			stick.x = dx;
			stick.y = dy;
			knob.style.transform = `translate(${dx * radius * 0.6}px, ${dy * radius * 0.6}px)`;
		};
		stickEl.addEventListener("pointerdown", (e) => {
			stickId = e.pointerId;
			try {
				stickEl.setPointerCapture(e.pointerId);
			} catch {
				// 合成イベントなどでキャプチャできなくても操作は続ける
			}
			moveStick(e);
		});
		stickEl.addEventListener("pointermove", (e) => {
			if (e.pointerId === stickId) moveStick(e);
		});
		const release = (e: PointerEvent) => {
			if (e.pointerId !== stickId) return;
			stickId = null;
			stick.x = stick.y = 0;
			knob.style.transform = "";
		};
		stickEl.addEventListener("pointerup", release);
		stickEl.addEventListener("pointercancel", release);

		for (const btn of pad.querySelectorAll<HTMLButtonElement>("button")) {
			const act = btn.dataset.act;
			const set = (v: boolean) => (e: PointerEvent) => {
				e.preventDefault();
				btn.classList.toggle("is-down", v);
				if (act === "sonar") {
					if (v) state.sonar = true;
				} else if (act === "up" || act === "down") {
					touchRise[act] = v;
				}
			};
			btn.addEventListener("pointerdown", set(true));
			btn.addEventListener("pointerup", set(false));
			btn.addEventListener("pointercancel", set(false));
			btn.addEventListener("pointerleave", set(false));
		}
		cleanups.push(() => pad.remove());
	}

	/** 毎フレーム呼んで、キーとスティックを合成した値に更新する */
	function poll() {
		const kf = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
		const kt = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
		const kr = (keys.rise ? 1 : 0) - (keys.sink ? 1 : 0);
		// スティックは中央付近を遊びにする
		const dead = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
		state.forward = clamp1(kf + dead(-stick.y));
		state.turn = clamp1(kt + dead(-stick.x));
		state.rise = clamp1(kr + (touchRise.up ? 1 : 0) - (touchRise.down ? 1 : 0));
		return state;
	}

	function dispose() {
		window.removeEventListener("keydown", keydown);
		window.removeEventListener("keyup", keyup);
		window.removeEventListener("blur", blur);
		for (const c of cleanups) c();
	}

	return { state, poll, dispose };
}

function clamp1(v: number) {
	return Math.max(-1, Math.min(1, v));
}
