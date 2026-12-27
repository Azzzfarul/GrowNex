// What a sensor/relay node has fitted, chosen when claiming it and on its device screen, and copied
// onto its zone. Same rules as web lib/modules.js and the server's services/modules.js.
// Light and fertilizer default to absent; the rest came later, so a board saved before them has them all.
import 'package:flutter/material.dart';

import '../models/sensor_reading_model.dart';

class FittedModule {
  final String key, zoneKey, label, short, group;
  final IconData icon;
  final bool fitted;     // default when the doc has no value
  final String? active;  // the device's intent field, for actuators
  const FittedModule(this.key, this.zoneKey, this.label, this.short, this.icon, this.group, this.fitted, [this.active]);
}

const fittedModules = <FittedModule>[
  FittedModule('hasIrrigationModule', 'hasIrrigation', 'Irrigation pump', 'Pump', Icons.water_drop_outlined, 'Actuators', true, 'irrigationActive'),
  FittedModule('hasFertilizerModule', 'hasFertilizer', 'Fertilizer pump', 'Fertilizer', Icons.science_outlined, 'Actuators', false, 'fertilizerActive'),
  FittedModule('hasLightingModule', 'hasLight', 'Grow light', 'Light', Icons.light_mode_outlined, 'Actuators', false, 'lightActive'),
  FittedModule('hasMoistureSensor', 'hasMoistureSensor', 'Soil moisture probe', 'Soil probe', Icons.grass, 'Sensors', true),
  FittedModule('hasClimateSensor', 'hasClimateSensor', 'Temperature & humidity', 'Temp & humidity', Icons.thermostat, 'Sensors', true),
  FittedModule('hasLightSensor', 'hasLightSensor', 'Light sensor', 'Light sensor', Icons.wb_sunny_outlined, 'Sensors', true),
];

/// Device doc → { hasIrrigationModule: bool, … } with the defaults above applied.
Map<String, bool> modulesOf(Map<String, dynamic>? d) =>
    {for (final m in fittedModules) m.key: d?[m.key] as bool? ?? m.fitted};

/// The fields copied onto a zone for its sensor node. null (no node): no actuators, and the sensor
/// flags back to their default, so the zone's "no sensor node" states show rather than "not measured".
Map<String, bool> zoneModules(Map<String, bool>? mods) =>
    {for (final m in fittedModules) m.zoneKey: mods != null ? mods[m.key]! : m.group == 'Sensors'};

/// The zone fields written when device doc [d] becomes its sensor node. The last board's readings and
/// status are cleared: with the new board online they would show as live until its first reading.
Map<String, dynamic> zoneBoard(String id, Map<String, dynamic> d) => {
      'deviceId': id,
      'deviceOnline': d['status'] == 'online',
      'latestTemp': null, 'latestHumid': null, 'latestLight': null, 'latestMoisture': null, 'latestTimestamp': null,
      'status': 'unknown', 'alertSummary': null,
      ...zoneModules(modulesOf(d)),
    };

/// Pumps and light switched off for parts the board no longer has, so a running one stops.
Map<String, bool> offForRemoved(Map<String, bool> mods) =>
    {for (final m in fittedModules) if (m.active != null && mods[m.key] == false) m.active!: false};

typedef Sensors = ({bool moisture, bool climate, bool light});
const allSensors = (moisture: true, climate: true, light: true);

/// Zone (or device) doc → which sensors it has. Missing = fitted.
Sensors sensorsOf(Map<String, dynamic>? z) => (
      moisture: z?['hasMoistureSensor'] != false,
      climate: z?['hasClimateSensor'] != false, // DHT11: temperature + humidity
      light: z?['hasLightSensor'] != false,
    );

/// "Not measured: soil moisture and light", or null when every sensor is fitted.
String? notMeasuredText(Sensors s) {
  final off = [
    if (!s.climate) 'temperature and humidity',
    if (!s.light) 'light',
    if (!s.moisture) 'soil moisture',
  ];
  return off.isEmpty ? null : 'Not measured: ${off.join(', ')}';
}

/// History with the readings of sensors the zone doesn't have fitted removed (they may predate the
/// switch), so charts, compliance and plant health only see what the zone measures.
List<SensorReading> maskReadings(List<SensorReading> readings, Sensors s) {
  if (s.climate && s.light && s.moisture) return readings;
  return [
    for (final r in readings)
      SensorReading(
        id: r.id,
        plantId: r.plantId,
        timestamp: r.timestamp,
        temperature: s.climate ? r.temperature : null,
        humidity: s.climate ? r.humidity : null,
        lightLevel: s.light ? r.lightLevel : null,
        moisture: s.moisture ? r.moisture : null,
      ),
  ];
}
