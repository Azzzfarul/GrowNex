// What a sensor/relay node has fitted, chosen when claiming it and on its device page, and copied
// onto its zone. Same rules as the server's services/modules.js and mobile utils/modules.dart.
// Light and fertilizer default to absent; the rest came later, so a board saved before them has them all.
export const MODULES = [
  { key: 'hasIrrigationModule', zoneKey: 'hasIrrigation',     label: 'Irrigation pump', short: 'Pump', icon: 'water_drop',          group: 'Actuators', fitted: true,  active: 'irrigationActive' },
  { key: 'hasFertilizerModule', zoneKey: 'hasFertilizer',     label: 'Fertilizer pump', short: 'Fertilizer', icon: 'science',             group: 'Actuators', fitted: false, active: 'fertilizerActive' },
  { key: 'hasLightingModule',   zoneKey: 'hasLight',          label: 'Grow light', short: 'Light', icon: 'light_mode',          group: 'Actuators', fitted: false, active: 'lightActive' },
  { key: 'hasMoistureSensor',   zoneKey: 'hasMoistureSensor', label: 'Soil moisture probe', short: 'Soil probe', icon: 'grass',              group: 'Sensors',   fitted: true },
  { key: 'hasClimateSensor',    zoneKey: 'hasClimateSensor',  label: 'Temperature & humidity', short: 'Temp & humidity', icon: 'thermostat',      group: 'Sensors',   fitted: true },
  { key: 'hasLightSensor',      zoneKey: 'hasLightSensor',    label: 'Light sensor', short: 'Light sensor', icon: 'wb_sunny',            group: 'Sensors',   fitted: true },
]

// Device doc → { hasIrrigationModule: bool, … } with the defaults above applied.
export const modulesOf = (d) => Object.fromEntries(MODULES.map((m) => [m.key, d?.[m.key] ?? m.fitted]))

// The fields copied onto a zone for its sensor node. null (no node): no actuators, and the sensor
// flags back to their default, so the zone's "no sensor node" states show rather than "not measured".
export const zoneModules = (d) =>
  Object.fromEntries(MODULES.map((x) => [x.zoneKey, d ? modulesOf(d)[x.key] : x.group === 'Sensors']))

// The zone fields written when device doc d becomes its sensor node. The last board's readings and
// status are cleared: with the new board online they would show as live until its first reading.
export const zoneBoard = (id, d) => ({
  deviceId: id,
  deviceOnline: d.status === 'online',
  latestTemp: null, latestHumid: null, latestLight: null, latestMoisture: null, latestTimestamp: null,
  status: 'unknown', alertSummary: null,
  ...zoneModules(d),
})

// Pumps and light switched off for parts the board no longer has, so a running one stops.
export const offForRemoved = (mods) =>
  Object.fromEntries(MODULES.filter((m) => m.active && mods[m.key] === false).map((m) => [m.active, false]))

// Zone (or device) → which sensors it has. Missing = fitted.
export const sensorsOf = (z) => ({
  moisture: z?.hasMoistureSensor !== false,
  climate:  z?.hasClimateSensor  !== false,  // DHT22: temperature + humidity
  light:    z?.hasLightSensor    !== false,
})
export const hasIrrigation = (z) => z?.hasIrrigation !== false

// "Not measured: soil moisture and light", or null when every sensor is fitted.
export function notMeasuredText(z) {
  const s = sensorsOf(z)
  const off = [!s.climate && 'temperature and humidity', !s.light && 'light', !s.moisture && 'soil moisture'].filter(Boolean)
  return off.length ? `Not measured: ${off.join(', ')}` : null
}

// History of a zone with the readings of sensors it no longer has fitted removed (they may predate
// the switch), so charts, compliance and plant health only see what the zone measures.
const SENSOR_FIELDS = { climate: ['temperature', 'humidity'], light: ['lightLevel'], moisture: ['moisture'] }
export function maskReadings(readings, z) {
  const s = sensorsOf(z)
  const drop = Object.entries(SENSOR_FIELDS).filter(([k]) => !s[k]).flatMap(([, f]) => f)
  if (!drop.length) return readings
  return readings.map((r) => ({ ...r, ...Object.fromEntries(drop.map((f) => [f, null])) }))
}
