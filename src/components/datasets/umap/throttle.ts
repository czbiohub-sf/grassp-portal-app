export interface ThrottleState {
	lastExecutionTime: number;
	pendingCallback: (() => void) | null;
	timeoutId: ReturnType<typeof setTimeout> | null;
}
// Space abrupt color changes and replace queued work with the latest input.
export const WCAG_MIN_INTERVAL_MS = 350;
export function createThrottleState(): ThrottleState {
	return {
		lastExecutionTime: -Infinity,
		pendingCallback: null,
		timeoutId: null,
	};
}
export function throttledExecute(
	state: ThrottleState,
	callback: () => void,
	minInterval: number = WCAG_MIN_INTERVAL_MS,
	now: number = performance.now(),
): void {
	const elapsed = now - state.lastExecutionTime;
	if (elapsed >= minInterval) {
		state.lastExecutionTime = now;
		callback();
	} else {
		state.pendingCallback = callback;
		if (state.timeoutId === null) {
			const delay = minInterval - elapsed;
			state.timeoutId = setTimeout(() => {
				state.timeoutId = null;
				if (state.pendingCallback) {
					state.lastExecutionTime = performance.now();
					state.pendingCallback();
					state.pendingCallback = null;
				}
			}, delay);
		}
	}
}
export function clearThrottle(state: ThrottleState): void {
	if (state.timeoutId !== null) {
		clearTimeout(state.timeoutId);
		state.timeoutId = null;
	}
	state.pendingCallback = null;
	state.lastExecutionTime = -Infinity;
}
