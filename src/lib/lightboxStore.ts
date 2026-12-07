import { useSyncExternalStore } from 'react'

export type LightboxImage = {
  src: string
  caption?: string
}

type LightboxState = {
  images: LightboxImage[]
  index: number
}

let state: LightboxState = { images: [], index: 0 }

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function setState(patch: Partial<LightboxState>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

export function openLightbox(images: LightboxImage[], index = 0) {
  setState({ images, index })
}

export function closeLightbox() {
  setState({ images: [], index: 0 })
}

export function nextLightboxImage() {
  if (state.images.length < 2) return
  setState({ index: (state.index + 1) % state.images.length })
}

export function prevLightboxImage() {
  if (state.images.length < 2) return
  setState({
    index: (state.index - 1 + state.images.length) % state.images.length,
  })
}

export function isLightboxOpen() {
  return state.images.length > 0
}

export function useLightboxState(): LightboxState {
  return useSyncExternalStore(subscribe, () => state)
}
