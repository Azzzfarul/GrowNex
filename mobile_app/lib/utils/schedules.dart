// Automation schedule lists. Hand-ported from web client/src/lib/schedules.js — change both together.
// Entries use the formats the bridge's parsers accept (web_dashboard/server/src/services/mqttBridge.js).
const _t = r'([01]?\d|2[0-3]):[0-5]\d';
final _formats = <String, (RegExp, String)>{
  'water': (RegExp('^((MON|TUE|WED|THU|FRI|SAT|SUN)\\s+)?$_t\$'),
      'Watering time must look like 07:00 (24-hour), or MON 07:00 for one day.'),
  'light': (RegExp('^$_t\\s*[–-]\\s*$_t\$'), 'Lighting schedule must look like 08:00–18:00.'),
  'fert': (RegExp('^(MON|TUE|WED|THU|FRI|SAT|SUN)\\s+$_t\$'), 'Fertilizing schedule must look like MON 06:00.'),
};
const scheduleDays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

/// Configs saved before lists hold one string (or nothing).
List<String> scheduleList(dynamic v) =>
    v is List ? v.whereType<String>().toList() : (v is String && v.isNotEmpty ? [v] : []);

// "7:00" → "07:00", "8:00 - 18:00" → "08:00–18:00", "mon  6:00" → "MON 06:00"
String _canonical(String v) => v
    .trim()
    .toUpperCase()
    .replaceFirst(RegExp(r'\s*[–-]\s*'), '–')
    .replaceFirst(RegExp(r'\s+'), ' ')
    .replaceAllMapped(RegExp(r'(^|\D)(\d):'), (m) => '${m[1]}0${m[2]}:');

int _minutes(String hm) {
  final p = hm.split(':').map(int.parse).toList();
  return p[0] * 60 + p[1];
}

// A light window as minute ranges, split in two when it runs past midnight
List<(int, int)> _ranges(String w) {
  final p = w.split(RegExp('[–-]')).map(_minutes).toList();  // older saved entries may use a hyphen
  return p[0] < p[1] ? [(p[0], p[1])] : [(p[0], 1440), (0, p[1])];
}

// Touching counts: the bridge would fire one window's "off" and the next one's "on" in the same
// minute, in no set order, so the light could stay off for the second window.
bool _clashes(String a, String b) =>
    _ranges(a).any((x) => _ranges(b).any((y) => x.$1 <= y.$2 && y.$1 <= x.$2));

// Every-day (and light) entries first, then weekday ones Monday to Sunday, then unreadable old entries
String _sortKey(String v) => RegExp(r'^[A-Z]{3} \d').hasMatch(v)
    ? '${scheduleDays.indexOf(v.substring(0, 3)) + 1} ${v.substring(4)}'
    : RegExp(r'^\d').hasMatch(v) ? '0 $v' : '9 $v';

/// Adds [raw] to [list] (or replaces list[editIndex]). Returns the sorted list, or an error.
({List<String>? list, String? error}) upsertSchedule(List<String> list, String kind, String raw,
    [int editIndex = -1]) {
  final v = _canonical(raw);
  final (re, formatError) = _formats[kind]!;
  if (!re.hasMatch(v)) return (list: null, error: formatError);
  final others = [for (var i = 0; i < list.length; i++) if (i != editIndex) list[i]];
  // Older saved entries may be written "7:00".
  if (others.any((x) => _canonical(x) == v)) return (list: null, error: '$v is already in the list.');
  if (kind == 'water') {
    // An every-day time also runs on each weekday: the same time twice on one day would chain the runs.
    final time = v.substring(v.length - 5), weekly = v.length > 5;
    for (final x in others.map(_canonical)) {
      if (x.length >= 5 && x.substring(x.length - 5) == time && (x.length > 5) != weekly) {
        return (list: null, error: weekly
            ? '$time already waters every day.'
            : '$x is already in the list. Remove it to water every day at $time.');
      }
    }
  }
  if (kind == 'light') {
    final p = v.split('–');
    if (p[0] == p[1]) {
      return (list: null, error: 'The light must turn off at a different time than it turns on.');
    }
    // The earlier window's "off" would end an overlapping one early.
    // Early app versions saved free text (e.g. "6am-8pm"): such entries can't be compared, so skip them.
    for (final w in others) {
      if (re.hasMatch(_canonical(w)) && _clashes(_canonical(w), v)) {
        return (list: null, error: '$v overlaps or touches $w. Leave at least a minute between windows.');
      }
    }
  }
  return (list: [...others, v]..sort((a, b) => _sortKey(a).compareTo(_sortKey(b))), error: null);
}

/// Watering on chosen weekdays: one "DDD HH:MM" entry per day in [days] (none, or all seven, means one
/// every-day "HH:MM" entry), replacing list[editIndex] when editing. All or nothing: the list or the
/// first error. Web: upsertWatering in client/src/lib/schedules.js.
({List<String>? list, String? error}) upsertWatering(List<String> list, String time, List<String> days,
    [int editIndex = -1]) {
  var next = list, index = editIndex;
  for (final day in days.isNotEmpty && days.length < 7 ? days : ['']) {
    final r = upsertSchedule(next, 'water', day.isEmpty ? time : '$day $time', index);
    if (r.error != null) return r;
    next = r.list!;
    index = -1;
  }
  return (list: next, error: null);
}

/// How a watering entry reads in the list: "Every day 07:00", "Mon 07:00".
String wateringLabel(String v) {
  final c = _canonical(v);
  return RegExp(r'^[A-Z]{3} ').hasMatch(c)
      ? '${c[0]}${c.substring(1, 3).toLowerCase()} ${c.substring(4)}'
      : 'Every day $c';
}
