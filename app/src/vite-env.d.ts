/// <reference types="vite/client" />

declare module '@claralight-design/smooth-capsule' {
  import type { ReactNode } from 'react'
  export interface SmoothCapsuleProps {
    capWidth?: number
    capHeight?: number
    blur?: number
    tint?: string
    highlight?: boolean
    className?: string
    children?: ReactNode
  }
  export function SmoothCapsule(props: SmoothCapsuleProps): ReactNode
}
