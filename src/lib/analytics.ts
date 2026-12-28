declare global {
  interface Window {
    ym?: (counterId: number, method: string, ...args: unknown[]) => void
  }
}

const COUNTER_ID = 115381825

/**
 * Sends a goal to Yandex.Metrika. No-op when the counter is blocked
 * (ad-blockers remove window.ym) — never breaks the UI.
 */
export function trackGoal(goal: string, params?: Record<string, unknown>) {
  try {
    window.ym?.(COUNTER_ID, 'reachGoal', goal, params)
  } catch {
    /* counter unavailable */
  }
}
