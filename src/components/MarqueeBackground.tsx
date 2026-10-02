import React, { useEffect, useRef, useState } from 'react'

const ROW_HEIGHT = 30 // 20px font * 1.5 line-height (standard body text line spacing)
const PHRASE = 'attendance · task · deadline · assignment · reminders · '
const ROW_TEXT = PHRASE.repeat(14) // Repeated sequence ensures each half spans wider than 4K/5K viewports

export const MarqueeBackground: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [rowCount, setRowCount] = useState<number>(24)

  useEffect(() => {
    const updateRows = () => {
      if (!containerRef.current) return
      const h = containerRef.current.clientHeight
      const count = Math.ceil(h / ROW_HEIGHT)
      setRowCount(Math.max(count, 1))
    }

    updateRows()

    const observer = new ResizeObserver(updateRows)
    if (containerRef.current) {
      observer.observe(containerRef.current)
    }
    window.addEventListener('resize', updateRows)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateRows)
    }
  }, [])

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0 flex flex-col justify-start"
      style={{
        zIndex: 0,
        fontFamily:
          '"Plus Jakarta Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        fontSize: '20px',
        fontWeight: 400,
        color: 'rgba(200, 204, 208, 0.65)',
      }}
    >
      {Array.from({ length: rowCount }, (_, i) => {
        // Row 1 (i=0): scrolls left to right; Row 2 (i=1): right to left; alternating
        const isLeftToRight = i % 2 === 0
        return (
          <div
            key={i}
            className="w-full overflow-hidden flex whitespace-nowrap"
            style={{ height: `${ROW_HEIGHT}px`, lineHeight: `${ROW_HEIGHT}px` }}
          >
            <div className={isLeftToRight ? 'marquee-track-ltr' : 'marquee-track-rtl'}>
              <span className="shrink-0">{ROW_TEXT}</span>
              <span className="shrink-0">{ROW_TEXT}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default MarqueeBackground
