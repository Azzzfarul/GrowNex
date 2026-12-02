import 'schedules.dart';

/// "Fix with AI" on the Analytics screen: an AI advice item may carry `fix`, automation settings the
/// server already checked against the same rules as an automation plan (validateFix in server
/// aiAnalytics.js). The user sees current → new and confirms; only these fields are written.
/// Web: client/src/lib/automationFix.js.
const fixLabels = {
  'autoWateringEnabled': 'Auto watering',
  'wateringThreshold': 'Moisture threshold',
  'wateringSchedule': 'Watering times',
  'wateringDuration': 'Watering duration',
  'autoLightingEnabled': 'Auto lighting',
  'lightingSchedule': 'Light schedule',
  'autoFertilizingEnabled': 'Auto fertilizing',
  'fertilizingSchedule': 'Fertilizing times',
  'fertilizingDuration': 'Fertilizing duration',
};

String fixValue(String field, Object? v) {
  if (field.startsWith('auto')) return v == true ? 'On' : 'Off';
  if (field.endsWith('Schedule')) {
    final list = scheduleList(v);
    return list.isEmpty ? 'None' : list.join(', ');
  }
  if (v == null) return '—';
  if (field.endsWith('Duration')) return '$v s';
  return field == 'wateringThreshold' ? '$v%' : '$v';
}

/// (label, current, new) for each field the fix changes. current: the automationConfig doc, or null.
List<(String, String, String)> fixRows(Map<String, dynamic>? fix, Map<String, dynamic>? current) => [
      for (final f in (fix ?? const {}).keys)
        if (fixLabels.containsKey(f)) (fixLabels[f]!, fixValue(f, current?[f]), fixValue(f, fix![f])),
    ];

/// The merge write for automationConfig/{zoneId}: the fix's fields only, marked like an applied AI plan.
Map<String, dynamic> fixUpdate(Map<String, dynamic>? fix) => {
      for (final e in (fix ?? const {}).entries)
        if (fixLabels.containsKey(e.key)) e.key: e.value,
      'aiRecommended': true,
    };
