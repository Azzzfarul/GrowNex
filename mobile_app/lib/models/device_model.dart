import 'package:cloud_firestore/cloud_firestore.dart';

import '../utils/modules.dart';

class Device {
  final String id;
  final String userId;
  final String? assignedZoneId;
  final String deviceName;
  final String deviceType;
  final String status;
  /// What's fitted: { hasIrrigationModule, hasFertilizerModule, hasLightingModule, hasMoistureSensor,
  /// hasClimateSensor, hasLightSensor } (utils/modules.dart).
  final Map<String, bool> modules;
  bool get hasLightingModule => modules['hasLightingModule']!;
  bool get hasFertilizerModule => modules['hasFertilizerModule']!;
  bool get hasIrrigationModule => modules['hasIrrigationModule']!;
  bool get hasMoistureSensor => modules['hasMoistureSensor']!;
  final bool irrigationActive;
  final bool fertilizerActive;
  final bool lightActive;
  final DateTime? lastSync;

  Device({
    required this.id,
    required this.userId,
    this.assignedZoneId,
    required this.deviceName,
    required this.deviceType,
    required this.status,
    required this.modules,
    this.irrigationActive = false,
    this.fertilizerActive = false,
    this.lightActive = false,
    this.lastSync,
  });

  /// ESP32-CAM node (firmware_cam/). A zone links it through `cameraDeviceId`, not `deviceId`.
  bool get isCamera => deviceType == 'camera';

  String get typeLabel => isCamera
      ? 'Camera'
      : deviceType.toLowerCase() == 'indoor'
          ? 'Indoor'
          : 'Outdoor';

  factory Device.fromDocument(DocumentSnapshot doc) {
    final data = doc.data() as Map<String, dynamic>? ?? {};
    return Device.fromMap(doc.id, data);
  }

  factory Device.fromMap(String id, Map<String, dynamic> map) {
    final lastSyncValue = map['lastSync'];
    DateTime? lastSync;
    if (lastSyncValue is Timestamp) {
      lastSync = lastSyncValue.toDate();
    } else if (lastSyncValue is DateTime) {
      lastSync = lastSyncValue;
    }

    return Device(
      id: id,
      userId: map['userId'] as String? ?? '',
      assignedZoneId: map['assignedZoneId'] as String?,
      deviceName: map['deviceName'] as String? ?? 'Device',
      deviceType: map['deviceType'] as String? ?? 'indoor',
      status: map['status'] as String? ?? 'offline',
      modules: modulesOf(map),
      irrigationActive: map['irrigationActive'] as bool? ?? false,
      fertilizerActive: map['fertilizerActive'] as bool? ?? false,
      lightActive: map['lightActive'] as bool? ?? false,
      lastSync: lastSync,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'userId': userId,
      'assignedZoneId': assignedZoneId,
      'deviceName': deviceName,
      'deviceType': deviceType,
      'status': status,
      ...modules,
      'irrigationActive': irrigationActive,
      'fertilizerActive': fertilizerActive,
      'lightActive': lightActive,
      'lastSync': lastSync != null ? Timestamp.fromDate(lastSync!) : null,
    };
  }
}
