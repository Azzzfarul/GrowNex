// Daily per-user caps on the AI features, one doc per user:
// aiQuota/{uid} = { day: 'YYYY-MM-DD' (UTC), used: { summary, plan, profile, identify, diagnosis } }.
// Server-only: no security rule matches it, so a client can neither read nor reset it (users/{uid}
// is the user's to edit); the apps read their counts through GET /api/ai/usage.
// Only real model / Pl@ntNet calls count; answers from a cache are free.
// The same doc also counts a customer's support posts (used.support, routes/support.js), which
// aiUsage leaves out.

export const AI_LIMITS = { summary: 40, plan: 20, profile: 30, identify: 20, diagnosis: 30 }

const today = () => new Date().toISOString().slice(0, 10)

// Takes one of today's uses of `kind`: { ok: true, remaining } or { ok: false, remaining: 0 } when
// they're used up. A transaction, so parallel requests can't all pass the check. Called right
// before the paid call: a call that then fails still counts, since it was paid for.
export function reserveAi(db, uid, kind, { max = AI_LIMITS[kind], day = today() } = {}) {
  if (!max) throw new Error(`unknown AI kind: ${kind}`)
  const ref = db.collection('aiQuota').doc(uid)
  return db.runTransaction(async (tx) => {
    const q = (await tx.get(ref)).data()
    const used = q?.day === day ? { ...q.used } : {}
    const n = used[kind] ?? 0
    if (n >= max) return { ok: false, remaining: 0 }
    used[kind] = n + 1
    tx.set(ref, { day, used })
    return { ok: true, remaining: max - n - 1 }
  })
}

// Today's counts and the limits, for the apps' "N left today" captions.
export async function aiUsage(db, uid, day = today()) {
  const q = (await db.collection('aiQuota').doc(uid).get()).data()
  const used = q?.day === day ? q.used ?? {} : {}
  return {
    day,
    limits: AI_LIMITS,
    used: Object.fromEntries(Object.keys(AI_LIMITS).map(k => [k, used[k] ?? 0])),
  }
}
