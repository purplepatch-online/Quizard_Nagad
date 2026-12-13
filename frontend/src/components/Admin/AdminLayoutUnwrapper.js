'use client'

import { useEffect } from 'react'

export default function AdminLayoutUnwrapper() {
  useEffect(() => {
    // Include dialogs rendered into document.body through a portal.
    const selectionClasses = ['select-text', '[&_*]:!select-text']
      .filter(className => !document.body.classList.contains(className))
    document.body.classList.add(...selectionClasses)
    const el = document.querySelector('.ppm_quiz_body')
    if (el) {
      el.style.setProperty('max-width', '100%', 'important')
      el.style.setProperty('width', '100%', 'important')
      el.style.setProperty('margin', '0', 'important')
      el.style.setProperty('background', '#0b0f19', 'important')
      el.style.setProperty('box-shadow', 'none', 'important')
      el.style.setProperty('min-height', '100vh', 'important')
    }
    const appEl = document.querySelector('.App')
    if (appEl) {
      appEl.style.setProperty('display', 'block', 'important')
      appEl.style.setProperty('width', '100%', 'important')
      appEl.style.setProperty('max-width', '100%', 'important')
      appEl.style.setProperty('background', '#0b0f19', 'important')
    }

    return () => {
      document.body.classList.remove(...selectionClasses)
      // Revert if navigating away from admin
      if (el && !window.location.pathname.startsWith('/admin')) {
        el.style.removeProperty('max-width')
        el.style.removeProperty('width')
        el.style.removeProperty('margin')
        el.style.removeProperty('background')
        el.style.removeProperty('box-shadow')
      }
      if (appEl && !window.location.pathname.startsWith('/admin')) {
        appEl.style.removeProperty('display')
        appEl.style.removeProperty('width')
        appEl.style.removeProperty('max-width')
      }
    }
  }, [])

  return null
}
