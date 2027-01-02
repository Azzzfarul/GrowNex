// Client for the AI endpoints on the Express server. Every call degrades
// gracefully: on any network/HTTP/parse error it returns a fallback result so
// the UI keeps showing the local rule-based text (describeTrend /
// buildOverviewSummary in analytics_screen.dart).

import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import '../config.dart';

const aiSummaryKinds = ['overview', 'temperature', 'humidity', 'light', 'moisture'];

/// One AI advice item: the problem, why, what to do, and an automation `fix` the server already
/// checked (validateFix), or null when automation can't fix it.
class Advice {
  final String severity; // 'info' | 'warn' | 'critical'
  final String problem;
  final String? detail;
  final List<String> steps;
  final Map<String, dynamic>? fix;
  const Advice(this.severity, this.problem, {this.detail, this.steps = const [], this.fix});
}

class AiSummaryResult {
  final String source; // 'ai' | 'cache' | 'fallback' | 'none' (cacheOnly: nothing saved)
  final Map<String, String>? summaries; // keyed by aiSummaryKinds
  final List<Advice> advice;
  final String? reason; // 'limit' | 'disabled' | 'error' when source is 'fallback'
  /// The automation settings the fixes were checked against; a fix is only applied while they still hold.
  final Map<String, dynamic>? basis;
  const AiSummaryResult(this.source, this.summaries, this.advice, {this.reason, this.basis});

  bool get isAi => (source == 'ai' || source == 'cache') && summaries != null;

  static const AiSummaryResult empty = AiSummaryResult('fallback', null, [], reason: 'error');
}

/// Today's AI use (server: GET /api/ai/usage, counted per UTC day). Web: lib/aiUsage.js.
class AiUsage {
  final Map<String, int> limits; // summary | plan | profile | identify | diagnosis
  final Map<String, int> used;
  const AiUsage(this.limits, this.used);

  /// Uses left today, or null for an unknown kind.
  int? left(String kind) => limits[kind] == null ? null : (limits[kind]! - (used[kind] ?? 0)).clamp(0, limits[kind]!);

  AiUsage withRemaining(String kind, int remaining) =>
      limits[kind] == null ? this : AiUsage(limits, {...used, kind: limits[kind]! - remaining});
}

/// One shared copy for every "N left today" caption; AI responses update it through `remaining`.
final aiUsage = ValueNotifier<AiUsage?>(null);

void noteAiRemaining(String kind, Object? remaining) {
  final u = aiUsage.value;
  if (u != null && remaining is num) aiUsage.value = u.withRemaining(kind, remaining.toInt());
}

/// When the counts start again: the next UTC midnight, in local time.
DateTime aiResetAt([DateTime? now]) {
  final n = (now ?? DateTime.now()).toUtc();
  return DateTime.utc(n.year, n.month, n.day + 1).toLocal();
}

/// What to tell the user when an AI call fell back. Web: aiFallbackMessage in lib/aiSummary.js.
String aiFallbackMessage(String? reason) => switch (reason) {
      'limit' => "You've used today's AI requests for this feature. They reset tomorrow.",
      'disabled' => "AI isn't set up on the server.",
      _ => "The AI couldn't answer just now. Try again in a moment.",
    };

class Rationale {
  final String field;
  final String text;
  const Rationale(this.field, this.text);
}

class AutomationPlanResult {
  final String source; // 'ai' | 'fallback' | 'error'
  final Map<String, dynamic>? plan;
  final List<Rationale> rationale;
  final String? reason;
  const AutomationPlanResult(this.source, this.plan, this.rationale, {this.reason});
}

// One Pl@ntNet guess for a plant photo; score is 0..1.
class PlantMatch {
  final String species;
  final String? commonName;
  final double score;
  const PlantMatch(this.species, this.commonName, this.score);
}

class PlantProfileResult {
  final String source; // 'ai' | 'cache' | 'fallback' | 'error'
  final Map<String, dynamic>? profile;
  final String? reason;
  const PlantProfileResult(this.source, this.profile, {this.reason});
  bool get isAi => source == 'ai' || source == 'cache';
}

class AiSummaryService {
  const AiSummaryService();

  /// Loads today's counts into [aiUsage]; failures leave the captions hidden.
  Future<void> refreshUsage() async {
    try {
      final token = await FirebaseAuth.instance.currentUser?.getIdToken();
      if (token == null) return;
      final res = await http
          .get(Uri.parse('$apiBaseUrl/api/ai/usage'), headers: {'Authorization': 'Bearer $token'})
          .timeout(const Duration(seconds: 15));
      if (res.statusCode != 200) return;
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      Map<String, int> ints(Object? m) =>
          (m as Map? ?? {}).map((k, v) => MapEntry(k.toString(), (v as num?)?.toInt() ?? 0));
      aiUsage.value = AiUsage(ints(data['limits']), ints(data['used']));
    } catch (_) {}
  }

  Future<Map<String, dynamic>?> _post(String path, Map<String, dynamic> payload) async {
    final token = await FirebaseAuth.instance.currentUser?.getIdToken();
    if (token == null) return null;
    final res = await http
        .post(
          Uri.parse('$apiBaseUrl$path'),
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer $token',
          },
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 50));  // the server gives the model 45 s
    if (res.statusCode != 200) return null;
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<AiSummaryResult> fetchSummary(Map<String, dynamic> payload) async {
    try {
      final data = await _post('/api/ai/analytics-summary', payload);
      if (data == null) return AiSummaryResult.empty;
      noteAiRemaining('summary', data['remaining']);
      final s = data['summaries'];
      final summaries = s is Map
          ? s.map((k, v) => MapEntry(k.toString(), v.toString()))
          : null;
      final advice = (data['advice'] as List? ?? [])
          .whereType<Map>()
          .map((a) => Advice(
                (a['severity'] ?? 'info').toString(),
                (a['problem'] ?? '').toString(),
                detail: a['detail'] as String?,
                steps: (a['steps'] as List? ?? []).whereType<String>().toList(),
                fix: a['fix'] is Map ? (a['fix'] as Map).map((k, v) => MapEntry(k.toString(), v)) : null,
              ))
          .where((a) => a.problem.isNotEmpty)
          .toList();
      return AiSummaryResult((data['source'] ?? 'fallback').toString(), summaries, advice,
          reason: data['reason'] as String?,
          basis: data['basis'] is Map ? (data['basis'] as Map).map((k, v) => MapEntry(k.toString(), v)) : null);
    } catch (_) {
      return AiSummaryResult.empty;
    }
  }

  Future<AutomationPlanResult> fetchAutomationPlan(Map<String, dynamic> payload) async {
    try {
      final data = await _post('/api/ai/automation-plan', payload);
      if (data == null) return const AutomationPlanResult('error', null, []);
      noteAiRemaining('plan', data['remaining']);
      final plan = data['plan'] is Map
          ? (data['plan'] as Map).map((k, v) => MapEntry(k.toString(), v))
          : null;
      final rationale = (data['rationale'] as List? ?? [])
          .whereType<Map>()
          .map((r) => Rationale(
                (r['field'] ?? 'general').toString(),
                (r['text'] ?? '').toString(),
              ))
          .where((r) => r.text.isNotEmpty)
          .toList();
      return AutomationPlanResult((data['source'] ?? 'fallback').toString(), plan, rationale,
          reason: data['reason'] as String?);
    } catch (_) {
      return const AutomationPlanResult('error', null, []);
    }
  }

  Future<PlantProfileResult> fetchPlantProfile(Map<String, dynamic> payload) async {
    try {
      final data = await _post('/api/ai/plant-profile', payload);
      if (data == null) return const PlantProfileResult('fallback', null);
      noteAiRemaining('profile', data['remaining']);
      final profile = data['profile'] is Map
          ? (data['profile'] as Map).map((k, v) => MapEntry(k.toString(), v))
          : null;
      return PlantProfileResult((data['source'] ?? 'fallback').toString(), profile, reason: data['reason'] as String?);
    } catch (_) {
      return const PlantProfileResult('error', null);
    }
  }


  /// Pl@ntNet species guesses for a plant photo (server: POST /api/ai/identify-plant, which holds
  /// the key). Returns the matches, best first ([] = no match), or an error message to show.
  /// Web: identifyPlant in client/src/lib/aiSummary.js.
  Future<({List<PlantMatch> matches, String? error})> identifyPlant(List<int> photo) async {
    try {
      final token = await FirebaseAuth.instance.currentUser?.getIdToken();
      if (token == null) return (matches: const <PlantMatch>[], error: 'Not signed in.');
      final isPng = photo.length > 3 && photo[0] == 0x89 && photo[1] == 0x50;
      final res = await http
          .post(
            Uri.parse('$apiBaseUrl/api/ai/identify-plant'),
            headers: {'Content-Type': isPng ? 'image/png' : 'image/jpeg', 'Authorization': 'Bearer $token'},
            body: photo,
          )
          .timeout(const Duration(seconds: 30));
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      noteAiRemaining('identify', data['reason'] == 'limit' ? 0 : data['remaining']);
      if (res.statusCode != 200) {
        return (matches: const <PlantMatch>[], error: data['error'] as String? ?? 'Identification failed (${res.statusCode})');
      }
      if (data['source'] == 'unavailable') {
        return (matches: const <PlantMatch>[], error: "Plant identification isn't set up on the server.");
      }
      final matches = (data['results'] as List? ?? [])
          .whereType<Map>()
          .where((m) => m['species'] is String)
          .map((m) => PlantMatch(m['species'] as String, m['commonName'] as String?, (m['score'] as num?)?.toDouble() ?? 0))
          .toList();
      return (matches: matches, error: null);
    } catch (_) {
      return (matches: const <PlantMatch>[], error: "Couldn't identify the photo. Check that the server is running.");
    }
  }
}
