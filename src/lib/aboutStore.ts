import { useSyncExternalStore } from 'react'

type AboutState = {
  open: boolean
}

let state: AboutState = { open: false }

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function setState(patch: Partial<AboutState>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

export function openAbout() {
  setState({ open: true })
}

export function closeAbout() {
  setState({ open: false })
}

export function useAboutState(): AboutState {
  return useSyncExternalStore(subscribe, () => state)
}
