import { useEffect, type RefObject } from 'react'

type Options = {
  /** The open panel; a press inside it does not close it. */
  panelRef: RefObject<HTMLElement | null>
  /** Selector for the control that opens the panel: a press on it is left to its own toggle, and focus returns to it on Escape. */
  trigger: string
}

/** Closes a popup or drawer on a press outside it or on Escape (focus back on its trigger). */
export function useDismiss(open: boolean, close: () => void, { panelRef, trigger }: Options): void {
  useEffect(() => {
    if (!open) {
      return
    }

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (panelRef.current?.contains(target)) {
        return
      }
      if (target instanceof Element && target.closest(trigger)) {
        return
      }
      close()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close()
        document.querySelector<HTMLElement>(trigger)?.focus()
      }
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close, panelRef, trigger])
}
