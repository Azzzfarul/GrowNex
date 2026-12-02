import { useAiUsage, aiLeft, aiResetTime } from '../lib/aiUsage'

// "12 of 40 left today" next to an AI button; kind: summary | plan | profile | identify | diagnosis.
// prefix names the feature when one line holds several (e.g. "Suggest: ").
export default function AiQuotaNote({ kind, prefix = '', className = '' }) {
  const usage = useAiUsage()
  const left = aiLeft(usage, kind)
  if (left == null) return null
  const text = left ? `${left} of ${usage.limits[kind]} left today` : `daily limit reached, resets at ${aiResetTime()}`
  return (
    <span className={`text-body-sm ${left ? 'text-on-surface-variant' : 'text-error'} ${className}`}>
      {prefix ? prefix + text : text[0].toUpperCase() + text.slice(1)}
    </span>
  )
}
