// The signed-in user's AI use today (server: GET /api/ai/usage, counted per UTC day in aiQuota/{uid}).
// One shared copy for every "N left today" caption; AI responses carry the feature's `remaining`,
// which updates it without another request.
import { useEffect, useSyncExternalStore } from 'react'
import { auth } from '../firebase'

const API = import.meta.env.VITE_API_URL || ''
let usage = null   // { day, limits: { summary, plan, profile, identify, diagnosis }, used: { same } }
const subscribers = new Set()
const set = (u) => { usage = u; subscribers.forEach(f => f()) }

export async function refreshAiUsage() {
  try {
    const token = await auth.currentUser?.getIdToken()
    if (!token) return
    const res = await fetch(`${API}/api/ai/usage`, { headers: { Authorization: `Bearer ${token}` } })
    if (res.ok) set(await res.json())
  } catch { /* captions just stay hidden */ }
}

export function noteAiRemaining(kind, remaining) {
  if (usage?.limits?.[kind] != null && typeof remaining === 'number') {
    set({ ...usage, used: { ...usage.used, [kind]: usage.limits[kind] - remaining } })
  }
}

// Uses left today, or null while unknown.
export const aiLeft = (u, kind) => (u?.limits?.[kind] != null ? Math.max(0, u.limits[kind] - (u.used?.[kind] ?? 0)) : null)

// When the counts start again: the next UTC midnight, in the viewer's time.
export function aiResetTime(now = new Date()) {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
  return next.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function useAiUsage() {
  const u = useSyncExternalStore(
    (cb) => { subscribers.add(cb); return () => subscribers.delete(cb) },
    () => usage,
  )
  useEffect(() => { refreshAiUsage() }, [])
  return u
}
