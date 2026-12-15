import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;

import '../../config.dart';
import '../../models/support_request.dart';

// Help requests. Reads are live Firestore listeners; every write goes through the server
// (web_dashboard/server/src/routes/support.js), which validates it and notifies the other side.
// Web: client/src/lib/supportApi.js.
class SupportService {
  final _db = FirebaseFirestore.instance;

  // Sorted in code (newest activity first), so the query needs no composite index
  Stream<List<SupportRequest>> watchMine(String uid) => _db
      .collection('supportRequests')
      .where('userId', isEqualTo: uid)
      .snapshots()
      .map((s) => s.docs.map(SupportRequest.fromDocument).toList()
        ..sort((a, b) => (b.lastMessageAt ?? DateTime(0)).compareTo(a.lastMessageAt ?? DateTime(0))));

  Stream<SupportRequest?> watchRequest(String id) => _db
      .collection('supportRequests')
      .doc(id)
      .snapshots()
      .map((d) => d.exists ? SupportRequest.fromDocument(d) : null);

  Stream<List<SupportMessage>> watchMessages(String id) => _db
      .collection('supportRequests')
      .doc(id)
      .collection('messages')
      .orderBy('createdAt')
      .snapshots()
      .map((s) => s.docs.map(SupportMessage.fromDocument).toList());

  Future<({String? id, String? error})> create({
    required String kind,
    String? zoneId,
    required String subject,
    required String message,
    String? phone,
  }) async {
    final r = await _call('POST', '/api/support',
        {'kind': kind, 'zoneId': zoneId, 'subject': subject, 'message': message, 'phone': phone});
    return (id: r.json?['id'] as String?, error: r.error);
  }

  // Null on success, else a message to show
  Future<String?> reply(String id, String text) async =>
      (await _call('POST', '/api/support/$id/messages', {'text': text})).error;

  // Same shape as ZoneMemberService._call, but keeps the response body
  Future<({Map<String, dynamic>? json, String? error})> _call(String method, String path, Map<String, dynamic> body) async {
    try {
      final token = await FirebaseAuth.instance.currentUser?.getIdToken();
      if (token == null) return (json: null, error: 'Not signed in.');
      final req = http.Request(method, Uri.parse('$apiBaseUrl$path'))
        ..headers.addAll({'Content-Type': 'application/json', 'Authorization': 'Bearer $token'})
        ..body = jsonEncode(body);
      final res = await http.Response.fromStream(await req.send().timeout(const Duration(seconds: 20)));
      Map<String, dynamic>? json;
      try {
        json = jsonDecode(res.body) as Map<String, dynamic>;
      } catch (_) {}
      if (res.statusCode >= 200 && res.statusCode < 300) return (json: json, error: null);
      return (json: null, error: json?['error'] as String? ?? 'Request failed (${res.statusCode})');
    } catch (_) {
      return (json: null, error: "Couldn't reach the server. Check that it's running.");
    }
  }
}
