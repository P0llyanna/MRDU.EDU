import React, { useEffect, useState } from 'react'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'

interface ModalProps {
  isOpen: boolean
  onClose?: () => void
  disableClose?: boolean
  maxWidthClass?: string
  backdropClassName?: string
  panelClassName?: string
  ariaLabelledBy?: string
  ariaLabel?: string
  children: React.ReactNode
}

/**
 * Shared responsive modal shell.
 * Enforces dynamic viewport height (`dvh` with `vh` fallback), safe-area insets,
 * flex-column layout for independent inner scrolling, and background scroll lock.
 */
export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  disableClose = false,
  maxWidthClass = 'max-w-md',
  backdropClassName = 'bg-slate-900/50 backdrop-blur-xs',
  panelClassName = 'rounded-2xl sm:rounded-3xl',
  ariaLabelledBy,
  ariaLabel,
  children,
}) => {
  useBodyScrollLock(isOpen)

  const [viewportBox, setViewportBox] = useState<{ top: number; height: number } | null>(null)

  useEffect(() => {
    if (!isOpen) {
      setViewportBox(null)
      return
    }
    const vv = window.visualViewport
    if (!vv) return

    const syncViewport = () => {
      setViewportBox({
        top: Math.max(0, vv.offsetTop),
        height: vv.height,
      })
    }

    syncViewport()
    vv.addEventListener('resize', syncViewport)
    vv.addEventListener('scroll', syncViewport)
    return () => {
      vv.removeEventListener('resize', syncViewport)
      vv.removeEventListener('scroll', syncViewport)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || !onClose || disableClose) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, disableClose])

  if (!isOpen) return null

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && onClose && !disableClose) {
      onClose()
    }
  }

  return (
    <div
      onClick={handleBackdropClick}
      style={
        viewportBox
          ? { top: `${viewportBox.top}px`, height: `${viewportBox.height}px`, bottom: 'auto' }
          : undefined
      }
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-y-auto modal-backdrop ${backdropClassName} animate-in fade-in duration-150`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy}
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
        style={
          viewportBox
            ? { maxHeight: `${Math.max(200, viewportBox.height - 24)}px` }
            : undefined
        }
        className={`bg-white border border-slate-200 shadow-2xl w-full ${maxWidthClass} modal-panel ${panelClassName} animate-in fade-in zoom-in-95 duration-150`}
      >
        {children}
      </div>
    </div>
  )
}
