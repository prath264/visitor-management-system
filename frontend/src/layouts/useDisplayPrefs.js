import { useEffect, useState } from 'react'

function read(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback } catch { return fallback }
}
function write(key, value) {
  try { localStorage.setItem(key, value) } catch { /* private mode */ }
}

/** Text size (sm | md | lg) and theme (light | dark), applied to <html> and remembered per browser. */
export function useDisplayPrefs() {
  const [textSize, setTextSize] = useState(() => read('vms.textSize', 'md'))
  const [theme, setTheme] = useState(() => read('vms.theme', 'light'))

  useEffect(() => {
    document.documentElement.dataset.textSize = textSize
    write('vms.textSize', textSize)
  }, [textSize])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    write('vms.theme', theme)
  }, [theme])

  return { textSize, setTextSize, theme, setTheme }
}
