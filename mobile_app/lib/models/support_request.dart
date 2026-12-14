import 'package:cloud_firestore/cloud_firestore.dart';

DateTime? _date(Object? v) => v is Timestamp ? v.toDate() : (v is DateTime ? v : null);

// A customer's help request, written only by the server (routes/support.js); the apps read it live.
class SupportRequest {
  final String id;
  final String userId;
  final String userEmail;
  final String kind;      // 'setup' | 'problem'
  final String? zoneId;
  final String? zoneName;
  final String subject;
  final String? phone;
  final String status;    // 'open' | 'in_progress' | 'resolved'
  final String? assignedTo;
  final String? assignedEmail;
  final String lastMessageFrom;  // 'customer' | 'admin'
  final DateTime? lastMessageAt;
  final DateTime? createdAt;

  SupportRequest({
    required this.id,
    required this.userId,
    required this.userEmail,
    required this.kind,
    this.zoneId,
    this.zoneName,
    required this.subject,
    this.phone,
    required this.status,
    this.assignedTo,
    this.assignedEmail,
    required this.lastMessageFrom,
    this.lastMessageAt,
    this.createdAt,
  });

  factory SupportRequest.fromMap(String id, Map<String, dynamic> m) => SupportRequest(
        id: id,
        userId: m['userId'] as String? ?? '',
        userEmail: m['userEmail'] as String? ?? '',
        kind: m['kind'] as String? ?? 'problem',
        zoneId: m['zoneId'] as String?,
        zoneName: m['zoneName'] as String?,
        subject: m['subject'] as String? ?? '',
        phone: m['phone'] as String?,
        status: m['status'] as String? ?? 'open',
        assignedTo: m['assignedTo'] as String?,
        assignedEmail: m['assignedEmail'] as String?,
        lastMessageFrom: m['lastMessageFrom'] as String? ?? 'customer',
        lastMessageAt: _date(m['lastMessageAt']),
        createdAt: _date(m['createdAt']),
      );

  factory SupportRequest.fromDocument(DocumentSnapshot doc) =>
      SupportRequest.fromMap(doc.id, doc.data() as Map<String, dynamic>? ?? {});
}

class SupportMessage {
  final String id;
  final String authorId;
  final String authorEmail;
  final bool fromAdmin;
  final String text;
  final DateTime? createdAt;

  SupportMessage({
    required this.id,
    required this.authorId,
    required this.authorEmail,
    required this.fromAdmin,
    required this.text,
    this.createdAt,
  });

  factory SupportMessage.fromMap(String id, Map<String, dynamic> m) => SupportMessage(
        id: id,
        authorId: m['authorId'] as String? ?? '',
        authorEmail: m['authorEmail'] as String? ?? '',
        fromAdmin: m['fromAdmin'] as bool? ?? false,
        text: m['text'] as String? ?? '',
        createdAt: _date(m['createdAt']),
      );

  factory SupportMessage.fromDocument(DocumentSnapshot doc) =>
      SupportMessage.fromMap(doc.id, doc.data() as Map<String, dynamic>? ?? {});
}
