import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  collection, query, where, onSnapshot, getDocs, doc, getDoc, setDoc,
} from 'firebase/firestore'
import { db } from '../firebase'
import { fetchZoneStats } from '../lib/zoneStats'
import { sensorsOf, maskReadings, notMeasuredText } from '../lib/modules'
import { Link } from 'react-router-dom'
import Icon from '../components/ui/Icon'
import TextField from '../components/ui/TextField'
import Loading from '../components/ui/Loading'
import EmptyState from '../components/ui/EmptyState'
import PageHeader from '../components/layout/PageHeader'
import Dialog from '../components/ui/Dialog'
import AiQuotaNote from '../components/AiQuotaNote'
import { useAuth } from '../context/AuthContext'
import { withZone, canManageZone } from '../lib/admin'
import { fetchAiSummary, aiFallbackMessage } from '../lib/aiSummary'
import { fixRows, fixUpdate, settingsChanged } from '../lib/automationFix'
import { compliancePercent, hasConditions, plantHealth, plantHealthSummary } from '../lib/plantHealth'
import { PlantDetailModal } from './zones/PlantsTab'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts'

import {
  avg, avgPref, buildChartData, describeTrend, moistureBucketSeries, buildOverviewSummary, metricStats, formatMetricStats,
  healthScoreForPlant, zoneHealthScore, generateInsights,
  scoreColor, scoreBadge, scoreLabel,
} from '../lib/analytics'

// Recharts styling from the M3 tokens, so charts follow light/dark mode
const GRID = { strokeDasharray: '3 3', stroke: 'rgb(var(--md-outline-variant))', vertical: false }
const AXIS = { tick: { fontSize: 11, fill: 'rgb(var(--md-on-surface-variant))' }, stroke: 'rgb(var(--md-outline-variant))' }
const TIP_TEXT = { color: 'rgb(var(--md-inverse-on-surface))' }
const TOOLTIP = {
  contentStyle: { background: 'rgb(var(--md-inverse-surface))', border: 'none', borderRadius: 4, fontSize: 12 },
  labelStyle: TIP_TEXT,
  itemStyle: TIP_TEXT,
}

// ── Sub-components ────────────────────────────────────────────────────────────

function MetricCard({ icon, label, value, sub }) {
  return (
    <div className="card-filled p-4">
      <p className="flex items-center gap-2 text-label-lg text-on-surface-variant"><Icon name={icon} size={20} className="text-primary" />{label}</p>
      <p className="text-headline-sm text-on-surface mt-2">{value ?? '–'}</p>
      {sub && <p className="text-body-sm text-on-surface-variant mt-1">{sub}</p>}
    </div>
  )
}

function ChartCard({ title, caption, children }) {
  return (
    <section className="card p-5 min-w-0">
      <h3 className="card-title">{title}</h3>
      {caption && <div className="mt-1 mb-4">{caption}</div>}
      {children}
    </section>
  )
}

function SourceTag({ isAi }) {
  return (
    <span className={`tag h-5 ${isAi ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-surface-container-highest text-on-surface-variant'}`}>
      {isAi && <Icon name="auto_awesome" />}{isAi ? 'AI' : 'Auto'}
    </span>
  )
}

function SummaryLine({ text, isAi, variant }) {
  return (
    <div className={`flex items-start gap-2 text-on-surface-variant ${variant === 'card' ? 'text-body-lg' : 'text-body-sm'}`}>
      <SourceTag isAi={isAi} />
      <span>{text}</span>
    </div>
  )
}

function EmptyChart() {
  return <p className="h-[220px] grid place-items-center text-body-md text-on-surface-variant">No readings in this period.</p>
}

function ComplianceBar({ label, value }) {
  if (value == null) return null
  const bar = value >= 80 ? 'bg-primary' : value >= 60 ? 'bg-warning' : 'bg-error'
  return (
    <div>
      <div className="flex justify-between text-body-md mb-1.5">
        <span className="text-on-surface-variant">{label}</span>
        <span className="font-medium text-on-surface">{value}%</span>
      </div>
      <div className="h-2 bg-surface-container-highest rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${bar}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

const Advice = ({ tone, icon, text }) => (
  <div className={`banner ${tone}`}><Icon name={icon} /><span>{text}</span></div>
)

const ADVICE_TONE = {
  critical: { tone: 'bg-error-container text-on-error-container', icon: 'error' },
  warn:     { tone: 'bg-warning-container text-on-warning-container', icon: 'warning' },
  info:     { tone: 'bg-surface-container text-on-surface', icon: 'info' },
}

// One AI advice item: the problem, why, what to do, and "Fix with AI" when automation can fix it.
function AdviceCard({ advice, applied, onFix }) {
  const { tone, icon } = ADVICE_TONE[advice.severity] ?? ADVICE_TONE.info
  return (
    <div className={`rounded-xl p-4 ${tone}`}>
      <p className="flex items-start gap-2 text-title-sm"><Icon name={icon} size={20} className="shrink-0" />{advice.problem}</p>
      {advice.detail && <p className="text-body-sm mt-1 ml-7 opacity-90">{advice.detail}</p>}
      {advice.steps?.length > 0 && (
        <ol className="list-decimal text-body-sm mt-2 ml-11 space-y-1">
          {advice.steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      )}
      {advice.fix && (
        <div className="mt-3 ml-7">
          {applied
            ? <span className="tag bg-primary-container text-on-primary-container"><Icon name="check" />Applied to automation</span>
            : <button onClick={onFix} className="btn-filled btn-sm"><Icon name="auto_fix_high" />Fix with AI</button>}
        </div>
      )}
    </div>
  )
}

const isAiResult = (r) => (r?.source === 'ai' || r?.source === 'cache') && !!r.summaries

// ── Main component ────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const { user, isAdmin } = useAuth()
  const [ownZones,        setZones]           = useState([])
  const [extraZone,       setExtraZone]       = useState(null)  // a customer's zone an admin opened by link
  const [selectedZoneId,  setSelectedZoneId]  = useState('all')
  const [timeRange,       setTimeRange]       = useState('7days')
  const [readings,        setReadings]        = useState([])
  const [plants,          setPlants]          = useState([])
  const [loadingZones,    setLoadingZones]    = useState(true)
  const [loadingReadings, setLoadingReadings] = useState(false)
  const [aiSummaries,     setAiSummaries]     = useState({})
  const [aiLoading,       setAiLoading]       = useState(false)
  const [aiError,         setAiError]         = useState(null)
  const [showAi,          setShowAi]          = useState(true)    // AI analysis or the built-in summary, once both exist
  const [applied,         setApplied]         = useState([])      // indexes of advice whose fix was applied
  const [fixing,          setFixing]          = useState(null)    // { index, advice, current } in the confirm dialog
  const [fixBusy,         setFixBusy]         = useState(false)
  const [fixError,        setFixError]        = useState(null)
  const [editing,         setEditing]         = useState(null)  // a plant with no preferred conditions, opened to set them
  const [loadedFor,       setLoadedFor]       = useState(null)  // { zoneId, timeRange } of readings/plants
  // Bumped on every new selection; an AI answer for an older one is dropped (mobile: _fetchSeq).
  const loadSeq = useRef(0)

  // Live zone subscription
  useEffect(() => {
    if (!user) return
    return onSnapshot(
      query(collection(db, 'zones'), where('memberIds', 'array-contains', user.uid)),
      snap => {
        setZones(snap.docs.map(d => ({ id: d.id, ...d.data() })))
        setLoadingZones(false)
      },
      // Refused (e.g. live security rules older than zone sharing): stop loading instead of spinning
      err => { console.error('Zones listener failed:', err); setLoadingZones(false) },
    )
  }, [user])

  // ?zone=<id> (the zone page's banner, the admin console) selects that zone. An admin's link to a
  // customer's zone, which isn't in their own list, loads it on its own (once, not live).
  const [searchParams] = useSearchParams()
  const linkedZoneId = searchParams.get('zone')
  useEffect(() => {
    if (!linkedZoneId || !isAdmin || loadingZones || extraZone?.id === linkedZoneId) return
    if (ownZones.some(z => z.id === linkedZoneId)) return
    getDoc(doc(db, 'zones', linkedZoneId))
      .then(snap => snap.exists() && setExtraZone({ id: snap.id, ...snap.data() }))
      .catch(err => console.error('Linked zone failed:', err))
  }, [linkedZoneId, isAdmin, loadingZones, ownZones, extraZone])
  const zones = withZone(ownZones, extraZone)

  // Fetch readings + plants when zone selection or time range changes. Keyed on zone IDs, not
  // `zones`: the bridge rewrites every zone doc each minute, which would refetch (and re-call AI).
  const zoneIdsKey = zones.map(z => z.id).join(',')
  const linkApplied = useRef(false)
  useEffect(() => {
    if (linkApplied.current || !linkedZoneId || !zones.some(z => z.id === linkedZoneId)) return
    linkApplied.current = true
    setSelectedZoneId(linkedZoneId)
  }, [linkedZoneId, zoneIdsKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!zones.length) return
    let cancelled = false
    loadSeq.current++
    setLoadingReadings(true)
    setAiSummaries({})  // don't show the previous zone's AI text while loading
    setLoadedFor(null)  // nothing to analyse until this selection loads (a failed load leaves it null)
    setFixing(null)     // a fix confirmation belongs to the previous selection

    const cutoff = new Date()
    if (timeRange === 'today') cutoff.setHours(cutoff.getHours() - 24)
    else cutoff.setDate(cutoff.getDate() - 7)
    const targets = selectedZoneId === 'all' ? zones : zones.filter(z => z.id === selectedZoneId)

    Promise.all([
      Promise.all(targets.map(z => fetchZoneStats(z.id, cutoff).then(r => maskReadings(r, z)))).then(arr => arr.flat()),

      Promise.all(
        targets.map(z =>
          getDocs(query(collection(db, 'plants'), where('zoneId', '==', z.id)))
            .then(s => s.docs.map(d => ({ id: d.id, ...d.data() })))
        )
      ).then(arr => arr.flat()),
    ]).then(([r, p]) => {
      if (cancelled) return
      setReadings(r)
      setPlants(p)
      setLoadedFor({ zoneId: selectedZoneId, timeRange })
    }).catch(err => {
      console.error('Failed to load analytics:', err)
      if (!cancelled) { setReadings([]); setPlants([]) }  // don't leave the previous zone's charts up
    }).finally(() => {
      if (!cancelled) setLoadingReadings(false)
    })
    return () => { cancelled = true }
  }, [zoneIdsKey, selectedZoneId, timeRange]) // eslint-disable-line react-hooks/exhaustive-deps

  // The AI request for what's loaded (`loadedFor`, so a zone's ID never goes with another's readings),
  // or null when there's nothing for the AI to look at (All zones, or the selection hasn't loaded).
  function aiPayload() {
    if (!loadedFor || loadedFor.zoneId === 'all') return null
    if (loadedFor.zoneId !== selectedZoneId || loadedFor.timeRange !== timeRange) return null
    const { zoneId } = loadedFor  // its timeRange equals the selected one (checked above)
    const zone = zones.find(z => z.id === zoneId)
    if (!zone) return null
    const cd    = buildChartData(readings, timeRange)
    const tPref = avgPref(plants, 'preferredTemperatureMin', 'preferredTemperatureMax')
    const hPref = avgPref(plants, 'preferredHumidityMin',    'preferredHumidityMax')
    const mPref = avgPref(plants, 'preferredMoistureMin',    'preferredMoistureMax')
    const tRes  = describeTrend({ series: cd.map(d => d.temp),      pref: tPref, timeRange, label: 'temperature',   kind: 'temperature' })
    const hRes  = describeTrend({ series: cd.map(d => d.humidity),  pref: hPref, timeRange, label: 'humidity',      kind: 'humidity' })
    const lRes  = describeTrend({ series: cd.map(d => d.light),     pref: { min: null, max: null }, timeRange, label: 'light', kind: 'light' })
    const mRes  = describeTrend({ series: moistureBucketSeries(cd), pref: mPref, timeRange, label: 'soil moisture', kind: 'moisture' })
    return {
      zoneId,
      timeRange,
      labels: cd.map(d => d.label),
      series: {
        temperature: cd.map(d => d.temp),
        humidity:    cd.map(d => d.humidity),
        light:       cd.map(d => d.light),
        moisture:    moistureBucketSeries(cd),
      },
      prefs: { temperature: tPref, humidity: hPref, moisture: mPref },
      latest: {
        temp:     zone.latestTemp     ?? null,
        humid:    zone.latestHumid    ?? null,
        light:    zone.latestLight    ?? null,
        moisture: zone.latestMoisture ?? null,
      },
      plants: plants.map(p => ({ name: p.plantName, species: p.species ?? null })),
      ruleResults: {
        overview:    buildOverviewSummary({ selectedZone: zone, plants, results: { temperature: tRes, humidity: hRes, moisture: mRes } }).text,
        temperature: tRes.text,
        humidity:    hRes.text,
        light:       lRes.text,
        moisture:    mRes.text,
      },
    }
  }

  // On load, show an AI analysis only if one is already saved for exactly these readings and
  // settings (cacheOnly: free, no model call). A new one is asked for with the button (requestAi).
  useEffect(() => {
    setAiSummaries({}); setAiError(null); setAiLoading(false); setApplied([])
    const payload = aiPayload()
    if (!payload || !user) return
    let cancelled = false
    const seq = loadSeq.current
    user.getIdToken()
      .then(tok => fetchAiSummary(tok, { ...payload, cacheOnly: true }))
      .then(r => { if (!cancelled && seq === loadSeq.current && isAiResult(r)) { setAiSummaries(r); setShowAi(true) } })
    return () => { cancelled = true }
  }, [loadedFor, user]) // eslint-disable-line react-hooks/exhaustive-deps

  async function requestAi() {
    const payload = aiPayload()
    if (!payload || !user) return
    const seq = loadSeq.current
    setAiLoading(true); setAiError(null)
    const r = await user.getIdToken().then(tok => fetchAiSummary(tok, payload), () => ({ source: 'fallback', reason: 'error' }))
    if (seq !== loadSeq.current) return   // the user picked another zone or range meanwhile
    setAiLoading(false)
    if (isAiResult(r)) { setAiSummaries(r); setShowAi(true); setApplied([]) }
    else setAiError(aiFallbackMessage(r.reason))
  }

  // "Fix with AI": show current → new from the zone's saved automation, write it once confirmed.
  // The fix stays bound to the zone it was made for, and is only written while that zone's settings
  // are still the ones the AI checked it against (`basis`): checked on opening and again on Apply.
  const SETTINGS_CHANGED = "This zone's automation settings changed after this analysis. Get a new AI analysis before applying a fix."
  const readConfig = async (zoneId) => {
    const snap = await getDoc(doc(db, 'automationConfig', zoneId))
    return snap.exists() ? snap.data() : null
  }

  async function openFix(index, advice) {
    const zoneId = loadedFor?.zoneId, seq = loadSeq.current, basis = aiSummaries.basis
    if (!zoneId) return
    setFixError(null)
    try {
      const current = await readConfig(zoneId)
      if (seq !== loadSeq.current) return   // the user picked another zone or range meanwhile
      if (settingsChanged(basis, current)) return setAiError(SETTINGS_CHANGED)
      setFixing({ zoneId, seq, basis, index, advice, current })
    } catch (e) {
      console.error('Loading automation failed:', e)
      if (seq === loadSeq.current) setAiError("Couldn't load this zone's automation settings. Try again.")
    }
  }

  async function applyFix() {
    const f = fixing
    if (!f || f.seq !== loadSeq.current) return setFixing(null)
    setFixBusy(true); setFixError(null)
    try {
      if (settingsChanged(f.basis, await readConfig(f.zoneId))) {
        setFixing(null)
        return setAiError(SETTINGS_CHANGED)
      }
      await setDoc(doc(db, 'automationConfig', f.zoneId), fixUpdate(f.advice.fix), { merge: true })
      if (f.seq === loadSeq.current) setApplied(a => [...a, f.index])
      setFixing(null)
    } catch (e) {
      console.error('Applying the fix failed:', e)
      setFixError("Couldn't save the change. Check your connection and try again.")
    } finally {
      setFixBusy(false)
    }
  }

  // Its details may have been saved (or the plant removed): read that one plant again. If it changed,
  // the AI analysis was made for the old plants, so drop it and look for a saved one again.
  async function closePlant() {
    const { id, ...before } = editing
    setEditing(null)
    try {
      const snap = await getDoc(doc(db, 'plants', id))
      if (JSON.stringify(snap.data()) === JSON.stringify(before)) return
      loadSeq.current++
      setLoadedFor(l => l && { ...l })
      setPlants(ps => ps.flatMap(p => p.id !== id ? [p] : snap.exists() ? [{ id, ...snap.data() }] : []))
    } catch (e) {
      console.error('Plant reload failed:', e)
    }
  }

  if (loadingZones) return <div><PageHeader title="Analytics" /><Loading /></div>

  const isAllZones   = selectedZoneId === 'all'
  const selectedZone = isAllZones ? null : zones.find(z => z.id === selectedZoneId)
  const activeZones  = isAllZones ? zones : zones.filter(z => z.id === selectedZoneId)
  // A single zone shows only what its sensor node measures (All zones: everything).
  const fitted       = sensorsOf(selectedZone)
  const notMeasured  = selectedZone?.deviceId ? notMeasuredText(selectedZone) : null
  const monitored    = fitted.climate || fitted.light || fitted.moisture
  const canManage    = canManageZone(selectedZone, user, isAdmin)  // the board's settings: the zone owner's, or an admin's

  // Summary card values from live latestXxx fields
  const avgTemp     = avg(activeZones.map(z => z.latestTemp).filter(v => v != null))
  const avgHumid    = avg(activeZones.map(z => z.latestHumid).filter(v => v != null))
  const avgLight    = avg(activeZones.map(z => z.latestLight).filter(v => v != null))
  const avgMoisture = avg(activeZones.map(z => z.latestMoisture).filter(v => v != null))

  // Plants Healthy count
  const plantScores  = plants.map(p => {
    const zone = zones.find(z => z.id === p.zoneId)
    return zone ? healthScoreForPlant(zone, p) : null
  }).filter(s => s != null)
  const healthyCount = plantScores.filter(s => s >= 70).length

  const unset = plants.filter(p => !hasConditions(p))  // left out of every score on this page

  // Chart data
  const chartData     = buildChartData(readings, timeRange)
  const noReadings    = chartData.length === 0

  // Zone-specific computations (only when a specific zone is selected)
  const score     = selectedZone ? zoneHealthScore(selectedZone, plants) : null
  const moistPref = avgPref(plants, 'preferredMoistureMin',    'preferredMoistureMax')
  const tempPref  = avgPref(plants, 'preferredTemperatureMin', 'preferredTemperatureMax')
  const humidPref = avgPref(plants, 'preferredHumidityMin',    'preferredHumidityMax')
  const compTemp  = selectedZone ? compliancePercent(readings, 'temperature', tempPref.min, tempPref.max)  : null
  const compMoist = selectedZone ? compliancePercent(readings, 'moisture',    moistPref.min, moistPref.max) : null
  const compHumid = selectedZone ? compliancePercent(readings, 'humidity',    humidPref.min, humidPref.max) : null

  const ranking = selectedZone
    ? plants
        .map(p => ({ plant: p, health: plantHealth(p, selectedZone, readings) }))
        .filter(x => x.health.score != null)
        .sort((a, b) => b.health.score - a.health.score)
    : []

  const insights = selectedZone ? generateInsights(selectedZone, plants, readings) : []

  // Per-graph + overview summaries (AI value preferred, rule-based fallback otherwise)
  const tempRes  = describeTrend({ series: chartData.map(d => d.temp),     pref: tempPref,  timeRange, label: 'temperature',   kind: 'temperature' })
  const humidRes = describeTrend({ series: chartData.map(d => d.humidity), pref: humidPref, timeRange, label: 'humidity',      kind: 'humidity' })
  const lightRes = describeTrend({ series: chartData.map(d => d.light),    pref: { min: null, max: null }, timeRange, label: 'light', kind: 'light' })
  const moistRes = describeTrend({ series: moistureBucketSeries(chartData), pref: moistPref, timeRange, label: 'soil moisture', kind: 'moisture' })
  const overviewRes = buildOverviewSummary({
    selectedZone, plants,
    results: { temperature: tempRes, humidity: humidRes, moisture: moistRes },
  })
  const graphRes = { temperature: tempRes, humidity: humidRes, light: lightRes, moisture: moistRes }

  // The AI analysis, when there is one and the user hasn't switched back to the built-in summary
  const hasAi    = isAiResult(aiSummaries)
  const aiActive = hasAi && showAi
  const aiMap    = aiActive ? aiSummaries.summaries : {}
  const aiAdvice = aiActive && Array.isArray(aiSummaries.advice) ? aiSummaries.advice : []

  const chart = (key, color) => (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={chartData} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="label" {...AXIS} minTickGap={24} />
        <YAxis {...AXIS} width={40} />
        <Tooltip {...TOOLTIP} />
        <Line type="monotone" dataKey={key} stroke={color} strokeWidth={2} dot={false} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  )

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Growing conditions and plant health over time"
        filters={zones.length > 0 && <>
          <TextField as="select" label="Zone" value={selectedZoneId} onChange={e => setSelectedZoneId(e.target.value)} className="flex-1 min-w-0 sm:flex-none sm:w-52">
            <option value="all">All zones</option>
            {zones.map(z => <option key={z.id} value={z.id}>{z.zoneName}</option>)}
          </TextField>
          <div role="group" aria-label="Time range" className="segmented">
            {['today', '7days'].map((t) => (
              <button key={t} onClick={() => setTimeRange(t)} aria-pressed={timeRange === t}>
                {timeRange === t && <Icon name="check" />}
                {t === 'today' ? '24 hours' : '7 days'}
              </button>
            ))}
          </div>
        </>}
      />

      {zones.length === 0 ? (
        <EmptyState icon="monitoring" title="No data yet" body="Create a zone and assign a sensor node; charts fill in as readings arrive." />
      ) : (
      <div className="space-y-6">
        <div className={`progress-linear -mt-3 ${loadingReadings ? '' : 'invisible'}`} role="progressbar" aria-label="Loading readings" />

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {fitted.climate  && <MetricCard icon="thermostat"          label="Avg temperature" value={avgTemp     != null ? `${avgTemp}°C` : null} />}
          {fitted.climate  && <MetricCard icon="humidity_percentage" label="Avg humidity"    value={avgHumid    != null ? `${avgHumid}%` : null} />}
          {fitted.light    && <MetricCard icon="light_mode"          label="Avg light"       value={avgLight    != null ? `${avgLight}%` : null} />}
          {fitted.moisture && <MetricCard icon="water_drop"          label="Avg moisture"    value={avgMoisture != null ? `${avgMoisture}%` : null} />}
          <MetricCard
            icon="local_florist"
            label="Plants healthy"
            value={plantScores.length > 0 ? `${healthyCount} / ${plantScores.length}` : null}
            sub={plantScores.length === 0 ? 'Set plant preferences first' : undefined}
          />
        </div>

        <div className={`grid grid-cols-1 gap-6 ${selectedZone ? 'lg:grid-cols-[minmax(0,1fr)_320px]' : ''}`}>
          {/* Summary */}
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h3 className="card-title">Summary</h3>
              {selectedZone && (hasAi ? (
                <div role="group" aria-label="Summary source" className="segmented">
                  {[[false, 'Built-in'], [true, 'AI analysis']].map(([ai, label]) => (
                    <button key={label} onClick={() => setShowAi(ai)} aria-pressed={showAi === ai}>
                      {showAi === ai && <Icon name="check" />}{label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <AiQuotaNote kind="summary" />
                  <button onClick={requestAi} disabled={aiLoading || loadingReadings} className="btn-tonal btn-sm">
                    <Icon name="auto_awesome" />{aiLoading ? 'Analysing…' : 'Get AI analysis'}
                  </button>
                </div>
              ))}
            </div>
            {aiError && <p className="text-body-sm text-error mb-3" role="alert">{aiError}</p>}
            <SummaryLine variant="card" text={aiMap.overview ?? overviewRes.text} isAi={aiMap.overview != null} />
            {aiActive ? (
              aiAdvice.length > 0 ? (
                <div className="grid gap-3 mt-4 xl:grid-cols-2">
                  {aiAdvice.map((a, i) => (
                    <AdviceCard key={i} advice={a} applied={applied.includes(i)} onFix={() => openFix(i, a)} />
                  ))}
                </div>
              ) : <p className="text-body-md text-on-surface-variant mt-3">Nothing needs changing right now.</p>
            ) : selectedZone && insights.length > 0 ? (
              <div className="grid gap-2 mt-4 xl:grid-cols-2">
                {insights.map((ins, i) => (
                  <Advice key={i} text={ins.text}
                    tone={ins.ok === true ? 'bg-primary-container text-on-primary-container' : ins.ok === false ? 'banner-warning' : 'bg-surface-container text-on-surface-variant'}
                    icon={ins.ok === true ? 'check_circle' : ins.ok === false ? 'warning' : 'info'} />
                ))}
              </div>
            ) : null}
          </section>

          {/* Zone health score */}
          {selectedZone && (
            <section className="card p-5 flex flex-col">
              <h3 className="card-title mb-3">Zone health</h3>
              {score == null ? (
                <p className="text-body-md text-on-surface-variant">Add plants with preferred conditions to compute a health score.</p>
              ) : (
                <>
                  <div className="flex items-end gap-3">
                    <span className={`text-display-md ${scoreColor(score)}`}>{score}%</span>
                    <span className={`tag h-7 px-3 mb-2 ${scoreBadge(score)}`}>{scoreLabel(score)}</span>
                  </div>
                  <p className="text-body-sm text-on-surface-variant mt-2">Current readings against the plants' preferred conditions.</p>
                </>
              )}
            </section>
          )}
        </div>

        {unset.length > 0 && !loadingReadings && (
          <section className="card-outlined p-5">
            <h3 className="card-title flex items-center gap-2"><Icon name="warning" size={20} className="text-warning" />Plants without preferred conditions</h3>
            <p className="text-body-md text-on-surface-variant mt-1 mb-3">These aren't scored or checked on this page. Open one to set its conditions, by hand or with AI.</p>
            <div className="flex flex-wrap gap-2">
              {unset.map(p => (
                <button key={p.id} onClick={() => setEditing(p)} className="chip">
                  <Icon name="potted_plant" size={18} />{p.plantName}
                  {isAllZones && <span className="text-on-surface-variant">· {zones.find(z => z.id === p.zoneId)?.zoneName}</span>}
                </button>
              ))}
            </div>
          </section>
        )}

        {notMeasured && monitored && (
          <p className="flex items-center gap-2 text-body-md text-on-surface-variant">
            <Icon name="info" size={20} />{notMeasured}
            {canManage && <> · <Link to={`/devices/${selectedZone.deviceId}`} className="text-primary hover:underline">Device settings</Link></>}
          </p>
        )}

        {/* Trend charts */}
        {!monitored ? (
          <EmptyState icon="sensors_off" title="This zone isn't monitored"
            body={`Its sensor node has no sensors ticked, so there are no trends to show.${canManage ? ' Tick the fitted sensors in Device settings.' : ''}`}
            action={canManage && <Link to={`/devices/${selectedZone.deviceId}`} className="btn-tonal">Device settings</Link>} />
        ) : (
        <div className={`grid grid-cols-1 gap-6 lg:grid-cols-2 transition-opacity ${loadingReadings ? 'opacity-50' : ''}`}>
          {[
            { title: 'Temperature (°C)', key: 'temp',     color: 'var(--chart-2)', kind: 'temperature', field: 'temperature', unit: '°C', pref: tempPref,  on: fitted.climate },
            { title: 'Humidity (%)',     key: 'humidity', color: 'var(--chart-3)', kind: 'humidity',    field: 'humidity',    unit: '%',  pref: humidPref, on: fitted.climate },
            { title: 'Light (%)',        key: 'light',    color: 'var(--chart-4)', kind: 'light',       field: 'lightLevel',  unit: '%',  pref: {},        on: fitted.light },
            { title: 'Soil moisture (%)', key: 'moisture', color: 'var(--chart-1)', kind: 'moisture',   field: 'moisture',    unit: '%',  pref: moistPref, on: fitted.moisture },
          ].filter(c => c.on).map(({ title, key, color, kind, field, unit, pref }) => (
            <ChartCard key={key} title={title} caption={<>
              <SummaryLine text={aiMap[kind] ?? graphRes[kind].text} isAi={aiMap[kind] != null} />
              {!noReadings && <p className="text-body-sm text-on-surface-variant mt-1">{formatMetricStats(metricStats(readings, field, pref), unit)}</p>}
            </>}>
              {noReadings ? <EmptyChart /> : chart(key, color)}
            </ChartCard>
          ))}
        </div>
        )}

        {/* Zone-specific sections */}
        {selectedZone && !loadingReadings && (compTemp != null || compMoist != null || compHumid != null || ranking.length > 0) && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
            {(compTemp != null || compMoist != null || compHumid != null) && (
              <section className="card p-5">
                <h3 className="card-title">Time in range</h3>
                <p className="text-body-sm text-on-surface-variant mb-5">Share of readings inside the plants' averaged preferred range.</p>
                <div className="space-y-4">
                  {fitted.climate  && <ComplianceBar label="Temperature"   value={compTemp} />}
                  {fitted.climate  && <ComplianceBar label="Humidity"      value={compHumid} />}
                  {fitted.moisture && <ComplianceBar label="Soil moisture" value={compMoist} />}
                </div>
              </section>
            )}

            {ranking.length > 0 && (
              <section className="card overflow-hidden">
                <h3 className="card-title p-5 pb-2">Plant ranking</h3>
                <ol>
                  {ranking.map(({ plant, health }, i) => (
                    <li key={plant.id} className="list-row items-start border-t border-outline-variant first:border-t-0">
                      <span className="list-icon w-8 h-8 text-label-lg bg-surface-container-highest text-on-surface-variant">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-body-lg text-on-surface truncate">{plant.plantName}</p>
                        <p className="text-body-sm text-on-surface-variant">{plantHealthSummary(health)}</p>
                      </div>
                      <span className={`tag ${scoreBadge(health.score)}`}>{health.score}%</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        )}
      </div>
      )}
      {editing && <PlantDetailModal plant={editing} zone={zones.find(z => z.id === editing.zoneId)} onClose={closePlant} />}
      {fixing && (
        <Dialog
          title="Apply this fix?"
          icon="auto_fix_high"
          size="md"
          busy={fixBusy}
          onClose={() => setFixing(null)}
          actions={<>
            <button onClick={() => setFixing(null)} disabled={fixBusy} className="btn-text">Cancel</button>
            <button onClick={applyFix} disabled={fixBusy} className="btn-filled">{fixBusy ? 'Applying…' : 'Apply'}</button>
          </>}
        >
          <p className="text-body-md text-on-surface-variant mb-4">{fixing.advice.problem} This changes the zone's automation:</p>
          <table className="table w-full">
            <thead><tr><th>Setting</th><th>Now</th><th>New</th></tr></thead>
            <tbody>
              {fixRows(fixing.advice.fix, fixing.current).map(([label, now, next]) => (
                <tr key={label}><td>{label}</td><td>{now}</td><td className="font-medium text-on-surface">{next}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="text-body-sm text-on-surface-variant mt-4">You can change it again any time in the zone's Automation tab.</p>
          {fixError && <p className="text-body-sm text-error mt-3" role="alert">{fixError}</p>}
        </Dialog>
      )}
    </div>
  )
}
