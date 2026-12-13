import { useEffect } from 'react'

let activeLockCount = 0
let prevHtmlOverflow = ''
let prevBodyOverflow = ''
let prevHtmlOverscroll = ''
let prevBodyOverscroll = ''

/**
 * Reference-counted body scroll lock for modals, drawers, and overlays.
 * Prevents background page scrolling while ensuring nested or sequential
 * overlays always restore the original scroll state on close/unmount.
 */
export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return

    if (activeLockCount === 0) {
      const html = document.documentElement
      const body = document.body
      prevHtmlOverflow = html.style.overflow
      prevBodyOverflow = body.style.overflow
      prevHtmlOverscroll = html.style.overscrollBehavior
      prevBodyOverscroll = body.style.overscrollBehavior

      html.style.overflow = 'hidden'
      body.style.overflow = 'hidden'
      html.style.overscrollBehavior = 'none'
      body.style.overscrollBehavior = 'none'
    }

    activeLockCount += 1

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1)
      if (activeLockCount === 0) {
        const html = document.documentElement
        const body = document.body
        html.style.overflow = prevHtmlOverflow
        body.style.overflow = prevBodyOverflow
        html.style.overscrollBehavior = prevHtmlOverscroll
        body.style.overscrollBehavior = prevBodyOverscroll
      }
    }
  }, [isLocked])
}
