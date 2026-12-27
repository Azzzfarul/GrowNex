import 'package:cloud_firestore/cloud_firestore.dart';

import '../../models/sensor_reading_model.dart';
import '../../models/zone_model.dart';
import '../../utils/analytics.dart';
import '../../utils/modules.dart';

class ZoneService {
  final FirebaseFirestore _firestore = FirebaseFirestore.instance;

  DocumentReference<Map<String, dynamic>> newZoneRef() => _firestore.collection('zones').doc();

  Future<void> createZoneWithId(Zone zone) async {
    if (zone.id.isEmpty) throw ArgumentError('Zone id is required');
    await _firestore.collection('zones').doc(zone.id).set(zone.toMap());
  }

  // A zone's hourly readings since [since], oldest first. One read per UTC day touched: 8 for
  // 7 days, 2 for the last 24 h. Web: fetchZoneStats in client/src/lib/zoneStats.js.
  Future<List<SensorReading>> getStats(String zoneId, DateTime since) async {
    final snap = await _firestore
        .collection('zones').doc(zoneId).collection('statsDaily')
        .where(FieldPath.documentId, isGreaterThanOrEqualTo: since.toUtc().toIso8601String().substring(0, 10))
        .get();
    return flattenDailyStats({for (final d in snap.docs) d.id: d.data()}, since);
  }

  // Clients can't list subcollections, so name them all (sensorReadings, stats and automationHistory
  // are legacy data). Keep in step with web ZoneDetailPage.jsx; the server's account deletion uses
  // recursiveDelete.
  static const zoneSubcollections = ['statsDaily', 'aiCache', 'snapshots', 'sensorReadings', 'stats', 'automationHistory'];

  // Zone doc plus its subcollections. Delete Storage files (snapshots) before calling this.
  Future<void> deleteZone(String zoneId) async {
    final zoneRef = _firestore.collection('zones').doc(zoneId);
    for (final sub in zoneSubcollections) {
      // Batched, so a large legacy backlog takes seconds rather than minutes.
      while (true) {
        final snap = await zoneRef.collection(sub).limit(400).get();
        if (snap.docs.isEmpty) break;
        final batch = _firestore.batch();
        for (final d in snap.docs) {
          batch.delete(d.reference);
        }
        await batch.commit();
      }
    }
    await zoneRef.delete();
  }

  // Zones the user owns or was added to, newest first. Sorted here rather than with orderBy, which
  // with array-contains would need a composite index.
  Stream<List<Zone>> watchZones(String userId) {
    return _firestore
        .collection('zones')
        .where('memberIds', arrayContains: userId)
        .snapshots()
        .map((snap) => snap.docs.map((d) => Zone.fromDocument(d)).toList()
          ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0))));
  }

  Future<Zone?> getZone(String zoneId) async {
    final doc = await _firestore.collection('zones').doc(zoneId).get();
    if (!doc.exists) return null;
    return Zone.fromDocument(doc);
  }

  // modules, online: the node's fitted parts (Device.modules) and whether it's online, copied onto the zone; omit when removing it.
  Future<void> updateZoneDevice(String zoneId, String? deviceId, {Map<String, bool>? modules, bool? online}) async {
    await _firestore.collection('zones').doc(zoneId).update({
      'deviceId': deviceId,
      'deviceOnline': ?online,
      ...zoneModules(deviceId != null ? modules : null),
    });
  }

  // The zone's ESP32-CAM. Keep it in step with the camera's devices.assignedZoneId.
  Future<void> updateZoneCamera(String zoneId, String? cameraDeviceId) async {
    await _firestore.collection('zones').doc(zoneId).update({'cameraDeviceId': cameraDeviceId});
  }

  Stream<Zone?> watchZone(String zoneId) {
    return _firestore
        .collection('zones')
        .doc(zoneId)
        .snapshots()
        .map((doc) => doc.exists ? Zone.fromDocument(doc) : null);
  }
}
