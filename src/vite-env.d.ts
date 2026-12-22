/// <reference types="vite/client" />

declare module 'virtual:portfolio-drafts' {
  const ids: string[]
  export default ids
}

declare module 'virtual:portfolio-order' {
  const entries: { id: string; size?: string; color?: string }[]
  export default entries
}
