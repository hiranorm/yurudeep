import { hudCss as css } from "./hud-style";

/** 画面に重ねる DOM の HUD。three.js 側は数値を渡すだけにする */
export function createHud(root: HTMLElement, totalChests: number) {
	const style = document.createElement("style");
	style.textContent = css;
	document.head.appendChild(style);

	const el = document.createElement("div");
	el.className = "sk-hud";
	el.innerHTML = `
		<div class="sk-panel sk-left">
			<div class="sk-row"><span class="sk-label">宝箱</span><span class="sk-chests">0 / ${totalChests}</span></div>
			<div class="sk-row"><span class="sk-label">酸素</span><span class="sk-bar"><span class="sk-bar-fill"></span></span></div>
			<div class="sk-row"><span class="sk-label">船体</span><span class="sk-bar sk-hull"><span class="sk-bar-fill"></span></span></div>
			<div class="sk-row"><span class="sk-label">深度</span><span class="sk-depth">0 m</span></div>
		</div>
		<div class="sk-compass" hidden>
			<div class="sk-arrow">▲</div>
			<div class="sk-dist"></div>
		</div>
		<div class="sk-panel sk-right">
			<div class="sk-label">SONAR</div>
			<div class="sk-sonar-bar"><span></span></div>
		</div>
		<div class="sk-hurt"></div>
		<div class="sk-toast"></div>
		<div class="sk-overlay"></div>`;
	root.appendChild(el);

	const q = <T extends HTMLElement>(sel: string) => el.querySelector(sel) as T;
	const chestsEl = q(".sk-chests");
	const o2Bar = q(".sk-bar:not(.sk-hull)");
	const o2Fill = o2Bar.querySelector(".sk-bar-fill") as HTMLElement;
	const hullBar = q(".sk-hull");
	const hullFill = hullBar.querySelector(".sk-bar-fill") as HTMLElement;
	const hurtEl = q(".sk-hurt");
	const depthEl = q(".sk-depth");
	const compass = q(".sk-compass");
	const arrow = q(".sk-arrow");
	const distEl = q(".sk-dist");
	const sonarFill = q(".sk-sonar-bar span");
	const toast = q(".sk-toast");
	const overlay = q(".sk-overlay");
	let toastTimer = 0;

	return {
		setChests(found: number) {
			chestsEl.textContent = `${found} / ${totalChests}`;
		},
		/** ratio: 0..1 */
		setOxygen(ratio: number) {
			o2Fill.style.width = `${Math.max(0, ratio) * 100}%`;
			o2Bar.classList.toggle("is-low", ratio < 0.2);
		},
		/** ratio: 0..1 */
		setHull(ratio: number) {
			hullFill.style.width = `${Math.max(0, ratio) * 100}%`;
			hullBar.classList.toggle("is-low", ratio < 0.3);
		},
		/** 被弾したときの赤いフラッシュ */
		hurt() {
			hurtEl.classList.remove("is-on");
			void hurtEl.offsetWidth; // アニメーションを最初から再生し直す
			hurtEl.classList.add("is-on");
		},
		setDepth(m: number) {
			depthEl.textContent = `${Math.round(m)} m`;
		},
		/** ratio: 0..1（1で撃てる） */
		setSonar(ratio: number) {
			sonarFill.style.width = `${ratio * 100}%`;
			sonarFill.parentElement?.classList.toggle("is-ready", ratio >= 1);
		},
		/** angle: 艇の正面を 0 とした目標の向き（ラジアン、右回り正）。dy: 目標の高さ − 艇の高さ */
		showCompass(angle: number, dist: number, dy: number, alpha: number) {
			compass.hidden = alpha <= 0;
			compass.style.opacity = String(Math.min(1, alpha));
			arrow.style.transform = `rotate(${angle}rad)`;
			const m = Math.round(dy);
			const vertical =
				Math.abs(m) < 3 ? "同じ深さ" : m > 0 ? `▲ ${m} m 上` : `▼ ${-m} m 下`;
			distEl.textContent = `約 ${Math.round(dist)} m ・ ${vertical}`;
		},
		/** ソナーを打った瞬間の、画面中央から広がる波紋 */
		pulse() {
			const p = document.createElement("div");
			p.className = "sk-pulse";
			el.appendChild(p);
			p.addEventListener("animationend", () => p.remove());
		},
		toast(text: string, ms = 2200) {
			toast.textContent = text;
			toast.classList.add("is-shown");
			clearTimeout(toastTimer);
			toastTimer = window.setTimeout(
				() => toast.classList.remove("is-shown"),
				ms,
			);
		},
		/** オーバーレイを出し、クリック（タップ／Enter／Space）で onStart を呼ぶ */
		showOverlay(html: string, onStart: () => void) {
			overlay.innerHTML = html;
			overlay.classList.add("is-shown");
			const go = (e: Event) => {
				if (
					e instanceof KeyboardEvent &&
					e.code !== "Enter" &&
					e.code !== "Space"
				)
					return;
				e.preventDefault();
				overlay.removeEventListener("pointerup", go);
				window.removeEventListener("keydown", go);
				overlay.classList.remove("is-shown");
				onStart();
			};
			// 直前の操作（Space の押しっぱなし等）で即スタートしないよう少し待つ
			setTimeout(() => {
				overlay.addEventListener("pointerup", go);
				window.addEventListener("keydown", go);
			}, 400);
		},
		dispose() {
			clearTimeout(toastTimer);
			el.remove();
			style.remove();
		},
	};
}

export type Hud = ReturnType<typeof createHud>;
