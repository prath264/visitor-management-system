import { useEffect, useState } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'

/*
  Wraps the pages built with Astryx (admin portal first). Astryx's own CSS only
  styles inside [data-astryx-theme], so the rest of the app is not affected.
  Light/dark follows the same `.dark` class the header toggle already sets on <html>.
  Brand colours (Acme teal) are set in src/astryx-brand.css.
*/
function useIsDark() {
  const get = () => document.documentElement.classList.contains('dark')
  const [dark, setDark] = useState(get)
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(get()))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

export function AstryxProvider({ children }) {
  const dark = useIsDark()
  return (
    <Theme theme={neutralTheme} mode={dark ? 'dark' : 'light'}>
      {children}
    </Theme>
  )
}
