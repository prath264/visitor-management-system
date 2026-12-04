export const DEVICE_KEY = 'vms.guardDevice'
export function readDevice() {
  try { return JSON.parse(localStorage.getItem(DEVICE_KEY)) } catch { return null }
}
/** Pull a request id out of a scanned pass token / URL / plain id. */
export function parseScan(text) {
  const t = text.trim()
  const m = /VR-\d{4}-\d{6}/i.exec(t)
  return m ? m[0].toUpperCase() : t
}
