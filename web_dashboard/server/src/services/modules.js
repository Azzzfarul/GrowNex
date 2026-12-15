// What a sensor/relay node has fitted, set per device on its claim/detail page and copied onto its
// zone (same sensor field names; irrigation is zones.hasIrrigation). The switches below came later
// than light and fertilizer, so a device or zone saved before them has every one (missing = fitted),
// while hasLightingModule / hasFertilizerModule still default to absent.
export const sensorsOf = d => ({
  moisture: d?.hasMoistureSensor !== false,
  climate:  d?.hasClimateSensor  !== false,  // DHT11: temperature + humidity
  light:    d?.hasLightSensor    !== false,
})

// Device doc → which actuators it can run.
export const actuatorFitted = (d, actuator) =>
  actuator === 'irrigation' ? d?.hasIrrigationModule !== false
    : actuator === 'fertilizer' ? !!d?.hasFertilizerModule
    : actuator === 'light' ? !!d?.hasLightingModule
    : false
