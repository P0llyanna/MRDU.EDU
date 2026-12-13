import React, { useEffect } from 'react'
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
      className={`fixed inset-0 z-50 flex items-center justify-center modal-backdrop ${backdropClassName} animate-in fade-in duration-150`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy}
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
        className={`bg-white border border-slate-200 shadow-2xl w-full ${maxWidthClass} modal-panel ${panelClassName} animate-in fade-in zoom-in-95 duration-150`}
      >
        {children}
      </div>
    </div>
  )
}
