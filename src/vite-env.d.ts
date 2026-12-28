/// <reference types="vite/client" />

declare module 'virtual:portfolio-drafts' {
  const ids: string[]
  export default ids
}

declare module 'virtual:portfolio-order' {
  const entries: {
    id: string
    size?: string
    color?: string
    section: string
  }[]
  export default entries
}

// <font-preview> — markdown element (::font-preview directive or raw HTML)
// rendered by FontPreview via ProjectContent's components map.
// React.JSX.IntrinsicElements extends the global JSX.IntrinsicElements,
// so augmenting the global namespace makes the tag a valid components key.
/* eslint-disable @typescript-eslint/no-unused-vars */
namespace JSX {
  interface IntrinsicElements {
    'font-preview': {
      src?: string
      name?: string
      className?: string
      style?: import('react').CSSProperties
    }
  }
}
/* eslint-enable @typescript-eslint/no-unused-vars */
