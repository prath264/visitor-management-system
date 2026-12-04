/*
  Goods, group and contractor requests (V4, V5, V6, V7, V9-V11) and their gate / host sides (H6, S4, S6).

  Planned endpoints, NOT built yet (tried first; while the backend answers 404 the pages use demo data and
  show a "Demo data" notice):
    POST /api/visitor/requests/{delivery|gate-deposit|group|contractor}     (visitor token)
    GET  /api/visitor/requests/{id}                                         GET /api/visitor/manage/{id}  (coordinator)
    GET  /api/host/goods                POST /api/host/goods/{id}/acknowledge | problem
    GET  /api/reception/goods           POST /api/reception/goods/{id}/receive | handover | problem
    GET  /api/reception/contractor/{id} POST /api/reception/contractor/{id}/worker-in | worker-out | goods-in
  Decisions applied: D1 host or department approves, D3 no security approval, D4 ID type + last 4 digits only,
  D5 no courier flow, D6 contractor pass covers the work window with one IN and one OUT per day.
*/
import { http } from './http'
import { withFallback } from './adminApi'

const today = () => new Date().toISOString().slice(0, 10)
const store = {
  deposits: [
    { id: 'GD-2026-000011', kind: 'gate-deposit', company: 'Blue Dart', awb: 'AWB123456', deliverTo: 'Priya Nair (Planning)', hostName: 'Priya Nair', department: 'Planning', gate: 'Gate 1 (Main)', expectedDate: today(), status: 'RECEIVED', receivedAt: new Date(Date.now() - 3600_000).toISOString(), items: [{ name: 'Document packets', qty: 3, receivedQty: 3 }], notes: [] },
    { id: 'GD-2026-000012', kind: 'gate-deposit', company: 'Siemens India', awb: '', deliverTo: 'Planning department', hostName: '', department: 'Planning', gate: 'Gate 1 (Main)', expectedDate: today(), status: 'EXPECTED', receivedAt: null, items: [{ name: 'Sensor modules', qty: 10, receivedQty: 0 }], notes: [] },
  ],
  contractors: [
    { id: 'VR-2026-000201', status: 'APPROVED', company: 'L&T Construction', workOrder: 'WO-5521', scope: 'Cable laying, Line 3 depot', location: 'North Depot', from: today(), to: new Date(Date.now() + 6 * 86400_000).toISOString().slice(0, 10), coordinator: 'Mahesh Pawar', coordinatorMobile: '98XXXXXX11',
      workers: [
        { id: 'w1', name: 'Ramesh Yadav', idType: 'Aadhaar', last4: '4821', today: 'NOT_ENTERED' },
        { id: 'w2', name: 'Sunil More', idType: 'PAN', last4: '903K', today: 'INSIDE' },
        { id: 'w3', name: 'Imran Khan', idType: 'Aadhaar', last4: '1177', today: 'DONE' },
        { id: 'w4', name: 'Ajay Gupta', idType: 'PAN', last4: '229B', today: 'NOT_ENTERED', missingOut: true, missingOutDate: 'yesterday' },
      ],
      materials: [
        { id: 'm1', name: 'Cable drum', qty: 4, unit: 'Nos', returnable: true, returnBy: today(), status: 'APPROVED', actualQty: null },
        { id: 'm2', name: 'Cement bags', qty: 40, unit: 'Nos', returnable: false, department: 'Civil', status: 'APPROVED', actualQty: null },
      ] },
  ],
  goodsHolds: [
    { id: 'GH-1', visitId: 'VR-2026-000118', visitor: 'Sana Shaikh', department: 'Planning', reason: 'Goods quantity differs from approved list', items: [{ name: 'Sample kit', qty: 2, actual: 3 }], status: 'HELD', notes: [] },
  ],
  submitted: [],
}
let seq = 300

/** POST a visitor request. Returns { id, status }. */
export const submitRequest = async (token, kind, payload) => (await withFallback(
  () => http(`/api/visitor/requests/${kind}`, { method: 'POST', token, body: payload }),
  () => {
    const id = `${kind === 'gate-deposit' ? 'GD' : 'VR'}-2026-${String(++seq).padStart(6, '0')}`
    if (kind === 'gate-deposit') store.deposits.unshift({ id, kind, company: payload.company, awb: payload.awb ?? '', deliverTo: payload.deliverToLabel, hostName: payload.deliverToLabel, department: payload.department ?? '', gate: payload.gate ?? '', expectedDate: payload.date, status: 'EXPECTED', receivedAt: null, items: payload.items.map((i) => ({ ...i, receivedQty: 0 })), notes: [] })
    return { id, status: kind === 'gate-deposit' ? 'EXPECTED' : 'PENDING_HOST_APPROVAL' }
  },
)).data

export const getManageVisit = (token, id) => withFallback(
  () => http(`/api/visitor/manage/${id}`, { token }),
  () => ({ ...store.contractors[0], id }),
)

/* H6 */
export const listHostGoods = () => withFallback(() => http('/api/host/goods'), () => store.deposits.filter((d) => d.status === 'RECEIVED' || d.status === 'ACK' || d.status === 'PROBLEM'))
export const hostGoodsAction = (id, action, body) => withFallback(
  () => http(`/api/host/goods/${id}/${action}`, { method: 'POST', body }),
  () => { const d = store.deposits.find((x) => x.id === id); d.status = action === 'acknowledge' ? 'ACK' : 'PROBLEM'; d.notes.push({ at: new Date().toISOString(), text: body.remarks || body.problem }); return d },
)

/* S4 */
export const listGateGoods = () => withFallback(() => http('/api/reception/goods'), () => store.deposits)
export const gateGoodsAction = (id, action, body) => withFallback(
  () => http(`/api/reception/goods/${id}/${action}`, { method: 'POST', body }),
  () => {
    const d = store.deposits.find((x) => x.id === id)
    if (action === 'receive') { d.status = 'RECEIVED'; d.receivedAt = new Date().toISOString(); d.items.forEach((it, i) => { it.receivedQty = body.quantities[i] }) }
    if (action === 'handover') { d.status = 'HANDED_OVER'; d.receiver = body.receiver }
    if (action === 'problem') { d.status = 'PROBLEM'; d.notes.push({ at: new Date().toISOString(), text: body.problem }) }
    return d
  },
)
export const createGateGoods = (body) => withFallback(
  () => http('/api/reception/goods', { method: 'POST', body }),
  () => { const id = `GD-2026-${String(++seq).padStart(6, '0')}`; store.deposits.unshift({ id, kind: 'gate-deposit', company: body.company, awb: body.awb ?? '', deliverTo: body.deliverToLabel, hostName: body.deliverToLabel, department: '', gate: '', expectedDate: today(), status: 'RECEIVED', receivedAt: new Date().toISOString(), items: body.items.map((i) => ({ ...i, receivedQty: i.qty })), notes: [] }); return { id } },
)

/* S6 */
export const getContractorVisit = (id) => withFallback(() => http(`/api/reception/contractor/${id}`), () => store.contractors.find((c) => c.id === id) ?? store.contractors[0])
export const contractorAction = (id, action, body) => withFallback(
  () => http(`/api/reception/contractor/${id}/${action}`, { method: 'POST', body }),
  () => {
    const c = store.contractors.find((x) => x.id === id) ?? store.contractors[0]
    if (action === 'clear-missing-out') c.workers.find((w) => w.id === body.workerId).missingOut = false
    if (action === 'worker-in') c.workers.find((w) => w.id === body.workerId).today = 'INSIDE'
    if (action === 'worker-out') c.workers.find((w) => w.id === body.workerId).today = 'DONE'
    if (action === 'goods-in') { const m = c.materials.find((x) => x.id === body.materialId); m.actualQty = body.actualQty; if (body.actualQty !== m.qty) m.status = 'HELD' }
    return c
  },
)

/* H4 / H8: the host or department approver decides on held goods (D7, Q12). Same path as a visit approval, also via the email link. */
export const listGoodsHolds = () => withFallback(() => http('/api/host/goods-holds'), () => store.goodsHolds)
export const decideGoodsHold = (id, decision, remarks) => withFallback(
  () => http(`/api/host/goods-holds/${id}/decision`, { method: 'POST', body: { decision, remarks } }),
  () => { const h = store.goodsHolds.find((x) => x.id === id); h.status = decision === 'RELEASE' ? 'RELEASE_APPROVED' : 'KEPT_ON_HOLD'; h.notes.push({ at: new Date().toISOString(), text: `${decision === 'RELEASE' ? 'Release approved' : 'Kept on hold'}${remarks ? `: ${remarks}` : ''}` }); return h },
)
