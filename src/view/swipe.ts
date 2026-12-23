// Turns the scrolling of a trackpad into steps: one swipe, one step.

/** A pause this long ends a swipe. */
const GAP_MS = 120;
const STEP_PX = 50;

export class SwipeSteps {
	private last = -Infinity;
	private distance = 0;
	/** Direction of the step this swipe already made, or 0. */
	private stepped = 0;
	private speed = 0;
	private peak = 0;
	/** The lowest speed since the swipe started to slow down. */
	private low: number | null = null;
	private skipping = false;

	/**
	 * Takes one wheel event, as its movement along the swipe's direction and
	 * across it. Returns 1 or -1 when it completes a step, otherwise 0.
	 */
	feed(along: number, across: number, time: number): -1 | 0 | 1 {
		this.at(time);
		if (this.skipping || (this.stepped && !this.startsAgain(along))) return 0;

		// Scrolling the other way always drifts a little; that's not a swipe.
		if (Math.abs(along) <= Math.abs(across)) {
			this.distance = 0;
			return 0;
		}
		this.distance += along;
		if (Math.abs(this.distance) < STEP_PX) return 0;
		const step = this.distance > 0 ? 1 : -1;
		this.reset();
		this.stepped = step;
		this.speed = this.peak = Math.abs(along);
		return step;
	}

	/** Whether an event at this time still belongs to a swipe that made its step. */
	hasStepped(time: number): boolean {
		return this.stepped !== 0 && time - this.last <= GAP_MS;
	}

	/** Leaves the rest of this swipe to normal scrolling. */
	skip(time: number): void {
		this.at(time);
		this.skipping = true;
	}

	private at(time: number): void {
		if (time - this.last > GAP_MS) this.reset();
		this.last = time;
	}

	/**
	 * A trackpad keeps scrolling for a while after the fingers lift, slower and
	 * slower. Turning back or clearly speeding up again means a new swipe.
	 */
	private startsAgain(along: number): boolean {
		const turned = Math.sign(along) === -this.stepped && Math.abs(along) > 4;
		this.speed = (this.speed * 2 + Math.abs(along)) / 3;
		this.peak = Math.max(this.peak, this.speed);
		if (this.low !== null) this.low = Math.min(this.low, this.speed);
		else if (this.speed < this.peak / 2) this.low = this.speed;
		const faster = this.low !== null && this.speed > 15 && this.speed > this.low * 3;
		if (turned || faster) this.reset();
		return turned || faster;
	}

	private reset(): void {
		this.distance = 0;
		this.stepped = 0;
		this.speed = 0;
		this.peak = 0;
		this.low = null;
		this.skipping = false;
	}
}
