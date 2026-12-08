class HapticEngine {
  private enabled = true;

  public setEnabled(val: boolean) {
    this.enabled = val;
  }

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  private pulse(pattern: number | number[]) {
    if (!this.enabled || !this.isSupported()) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors in restricted contexts
    }
  }

  tap() {
    this.pulse(12);
  }

  tick() {
    this.pulse(18);
  }

  move() {
    this.pulse(8);
  }

  impact() {
    this.pulse(26);
  }

  score() {
    this.pulse([16, 28, 16]);
  }

  powerUp() {
    this.pulse([18, 25, 28]);
  }

  error() {
    this.pulse([45, 35, 65]);
  }

  win() {
    this.pulse([24, 38, 24, 38, 55]);
  }

  achievement() {
    this.pulse([20, 28, 20, 28, 45]);
  }
}

export const haptics = new HapticEngine();
