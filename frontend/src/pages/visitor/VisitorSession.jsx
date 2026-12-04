import { createContext, useCallback, useContext, useMemo, useState } from 'react'

/*
  Visitor session for the public portal. This is separate from the staff
  mock auth in src/auth/AuthContext.jsx, which stays unchanged.

  - The visitor token lives in memory only (never localStorage), so a page
    refresh asks for OTP again. In production it becomes a short-lived JWT,
    ideally in an httpOnly cookie.
  - The wizard draft is kept in sessionStorage until submit, without the
    photo or the ID proof number. Those stay in memory only, so a shared
    reception or kiosk browser never stores them (doc 20).
*/
const VisitorSessionContext = createContext(null)
const DRAFT_KEY = 'vms.visitDraft'

const EMPTY_DRAFT = {
  visitType: 'NORMAL',
  locationId: '',
  building: '',
  gate: '',
  fullName: '',
  email: '',
  company: '',
  idProofType: '',
  idProofNumber: '',
  hostId: '',
  hostLabel: '',
  purpose: '',
  purposeOther: '',
  date: '',
  startTime: '',
  endTime: '',
  remarks: '',
  declarationAccepted: false,
}

function readDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    return raw ? { ...EMPTY_DRAFT, ...JSON.parse(raw) } : EMPTY_DRAFT
  } catch {
    return EMPTY_DRAFT
  }
}

function writeDraft(draft) {
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, idProofNumber: '' })) } catch { /* private mode */ }
}

export function VisitorSessionProvider({ children }) {
  const [session, setSession] = useState(null) // { mobile, token }
  const [draft, setDraftState] = useState(readDraft)
  const [photo, setPhoto] = useState(null) // data URL, memory only

  const setDraft = useCallback((patch) => {
    setDraftState((d) => {
      const next = { ...d, ...(typeof patch === 'function' ? patch(d) : patch) }
      writeDraft(next)
      return next
    })
  }, [])

  const clearDraft = useCallback(() => {
    setDraftState(EMPTY_DRAFT)
    setPhoto(null)
    try { sessionStorage.removeItem(DRAFT_KEY) } catch { /* private mode */ }
  }, [])

  const value = useMemo(
    () => ({
      session,
      signIn: (mobile, token) => setSession({ mobile, token }),
      signOut: () => setSession(null),
      draft,
      setDraft,
      clearDraft,
      photo,
      setPhoto,
    }),
    [session, draft, setDraft, clearDraft, photo],
  )

  return <VisitorSessionContext.Provider value={value}>{children}</VisitorSessionContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useVisitorSession() {
  const ctx = useContext(VisitorSessionContext)
  if (!ctx) throw new Error('useVisitorSession must be used inside <VisitorSessionProvider>')
  return ctx
}
