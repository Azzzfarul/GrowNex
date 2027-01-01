// On-device walkthrough of the app against the local sandbox (never the live project):
//   Firebase emulators + web_dashboard/server + web_dashboard/server/test/sandbox.js (broker and
//   fake node ESP32-MOB01) — see web_dashboard/README.md "Local sandbox". Then, on an Android
//   emulator: flutter test integration_test --dart-define=USE_FIREBASE_EMULATORS=true
import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:integration_test/integration_test.dart';
import 'package:mobile_app/main.dart' as app;

const deviceId = 'ESP32-MOB01';

// Once the account is deleted the test is signed out, and the security rules (rightly) refuse its
// reads, so the final checks ask the Firestore emulator as admin ("Bearer owner" skips the rules).
String get _adminDocs =>
    'http://10.0.2.2:8080/v1/projects/${Firebase.app().options.projectId}/databases/(default)/documents';
const _admin = {'Authorization': 'Bearer owner', 'Content-Type': 'application/json'};

Future<int> adminCountWhere(String collection, String field, String value) async {
  final res = await http.post(Uri.parse('$_adminDocs:runQuery'), headers: _admin, body: jsonEncode({
    'structuredQuery': {
      'from': [{'collectionId': collection}],
      'where': {'fieldFilter': {'field': {'fieldPath': field}, 'op': 'EQUAL', 'value': {'stringValue': value}}},
    },
  }));
  return (jsonDecode(res.body) as List).where((r) => r['document'] != null).length;
}

Future<int> adminCount(String path) async =>
    ((jsonDecode((await http.get(Uri.parse('$_adminDocs/$path'), headers: _admin)).body)['documents'] as List?) ?? []).length;

Future<bool> adminExists(String path) async =>
    (await http.get(Uri.parse('$_adminDocs/$path'), headers: _admin)).statusCode == 200;

String onScreen() =>
    find.byType(Text).evaluate().map((e) => (e.widget as Text).data).whereType<String>().toSet().join(' | ');

Future<void> pumpUntil(WidgetTester t, Finder f, {Duration timeout = const Duration(seconds: 20)}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    await t.pump(const Duration(milliseconds: 200));
    if (f.evaluate().isNotEmpty) return;
  }
  throw TestFailure('Timed out waiting for $f\nOn screen: ${onScreen()}');
}

Future<T> waitFor<T>(Future<T?> Function() check, String what, {Duration timeout = const Duration(seconds: 20)}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    final v = await check();
    if (v != null && v != false) return v;
    await Future<void>.delayed(const Duration(milliseconds: 300));
  }
  throw TestFailure('Timed out waiting for $what\nOn screen: ${onScreen()}');
}

Future<void> tap(WidgetTester t, Finder f) async {
  // Close the keyboard first, as a person would; an open one keeps scrolling the
  // focused field back into view.
  FocusManager.instance.primaryFocus?.unfocus();
  await t.pump(const Duration(milliseconds: 300));
  try {
    await pumpUntil(t, f, timeout: const Duration(seconds: 4));
  } on TestFailure {
    // Lists don't build rows that are off screen: scroll the page down to find it.
    final vertical = find.byWidgetPredicate((w) => w is Scrollable && w.axisDirection == AxisDirection.down);
    await t.scrollUntilVisible(f, 250, scrollable: vertical.last, maxScrolls: 30);
  }
  await pumpUntil(t, f);
  await t.ensureVisible(f.first);
  await t.pump();
  await t.tap(f.first);
  for (var i = 0; i < 4; i++) {
    await t.pump(const Duration(milliseconds: 200));  // let route transitions finish
  }
}

// Tap the field first, as a person would; typing into a field that isn't focused
// (e.g. after the keyboard was closed) is silently ignored on a real device.
Future<void> type(WidgetTester t, Finder f, String text) async {
  await pumpUntil(t, f);
  await t.tap(f);
  await t.pump(const Duration(milliseconds: 300));
  await t.enterText(f, text);
  await t.pump(const Duration(milliseconds: 300));
}

Finder field(String labelOrHint) => find.widgetWithText(TextField, labelOrHint).first;
Finder button(String label) => find.ancestor(of: find.text(label), matching: find.byWidgetPredicate((w) => w is ButtonStyleButton));
Finder navItem(String label) => find.descendant(of: find.byType(NavigationBar), matching: find.text(label));

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('register → claim → zone → plant → automation → analytics → delete account', (t) async {
    final email = 'mobile${DateTime.now().millisecondsSinceEpoch}@test.local';
    await app.main();
    await t.pump();
    final db = FirebaseFirestore.instance;

    // ── Register ──
    await tap(t, button('Register'));
    await type(t, field('Your username'), 'Mobile Tester');
    await type(t, field('you@example.com'), email);
    await type(t, field('Choose a password'), 'secret123');
    await type(t, field('Repeat your password'), 'secret123');
    await tap(t, button('Register'));
    await pumpUntil(t, navItem('Dashboard'));
    final uid = FirebaseAuth.instance.currentUser!.uid;
    expect((await db.doc('users/$uid').get()).data()?['username'], 'Mobile Tester');

    // ── Claim the fake device from the discovery list ──
    await tap(t, navItem('Devices'));
    await tap(t, find.text('Add device'));
    await tap(t, find.text(deviceId));
    await tap(t, button('Claim device'));
    await waitFor(() async => (await db.doc('devices/$deviceId').get()).data()?['userId'] == uid, 'claim');

    // ── Create a zone and assign the device ──
    await tap(t, navItem('Plants'));
    await tap(t, find.text('Add zone'));
    await type(t, field('Zone name'), 'Phone Zone');
    await tap(t, button('Create zone'));
    await tap(t, find.text('Phone Zone'));
    final zoneId = (await db.collection('zones').where('userId', isEqualTo: uid).get()).docs.single.id;
    await tap(t, find.text('Select device'));
    await tap(t, find.text(deviceId).last);
    await tap(t, button('Assign device'));
    await waitFor(() async => (await db.doc('zones/$zoneId').get()).data()?['deviceId'] == deviceId, 'assign');
    await waitFor(() async => (await db.doc('zones/$zoneId').get()).data()?['latestTemp'] == 26.5, 'live readings');
    await pumpUntil(t, find.text('Online'));

    // ── Add a plant (Suggest falls back without an AI key) ──
    await tap(t, find.text('Plants').last);
    await tap(t, find.text('Add plant'));
    await type(t, field('Species'), 'Basil');
    await tap(t, find.text('Suggest'));
    await t.pump(const Duration(seconds: 2));
    await tap(t, button('Add plant'));
    await tap(t, find.text('Add anyway'));  // no conditions set: the app warns first
    await pumpUntil(t, find.text('Basil'));

    // ── Automation: a toggle must not wipe the saved schedule ──
    await db.doc('automationConfig/$zoneId').set({'wateringSchedule': '06:30', 'wateringThreshold': 35});
    await tap(t, find.text('Automation'));
    await tap(t, find.text('Water'));
    await waitFor(() async => (await db.doc('devices/$deviceId').get()).data()?['irrigationConfirmed'] == true,
        'device confirmed irrigation on');
    await tap(t, find.text('Water'));
    await waitFor(() async => (await db.doc('devices/$deviceId').get()).data()?['irrigationConfirmed'] == false,
        'device confirmed irrigation off');

    await tap(t, find.byType(Switch).first);  // Water automation
    final cfg = await waitFor(() async {
      final d = (await db.doc('automationConfig/$zoneId').get()).data();
      return d?['autoWateringEnabled'] == true ? d : null;
    }, 'toggle saved');
    expect(cfg['wateringSchedule'], '06:30');
    expect(cfg['wateringThreshold'], 35);

    // Watering times: an old single-string config shows as a one-entry list
    Future<List?> savedTimes() async => (await db.doc('automationConfig/$zoneId').get()).data()?['wateringSchedule'] as List?;
    await pumpUntil(t, find.text('Every day 06:30'));
    await type(t, field('Watering time (e.g. 07:00)'), '7am');
    await tap(t, button('Add'));
    await pumpUntil(t, find.textContaining('Watering time must look like'));
    await type(t, field('Watering time (e.g. 07:00)'), '18:00');
    await tap(t, button('Add'));
    await type(t, field('Watering time (e.g. 07:00)'), '7:45');
    await tap(t, button('Add'));
    await pumpUntil(t, find.text('Every day 07:45'));
    await type(t, field('Watering time (e.g. 07:00)'), '18:00');
    await tap(t, button('Add'));
    await pumpUntil(t, find.textContaining('already in the list'));
    // A typed time that wasn't added blocks Save instead of being dropped
    await tap(t, button('Save'));
    await pumpUntil(t, find.textContaining('Add or update the time you typed'));
    expect((await db.doc('automationConfig/$zoneId').get()).data()?['wateringSchedule'], '06:30');  // untouched
    ScaffoldMessenger.of(t.element(find.byType(Scaffold).first)).clearSnackBars();
    await t.pump(const Duration(milliseconds: 500));
    await type(t, field('Watering time (e.g. 07:00)'), '');
    await tap(t, button('Save'));
    await waitFor(() async => (await savedTimes())?.join(',') == '06:30,07:45,18:00' ? true : null, 'times added');
    // Edit one, delete another
    await tap(t, find.byTooltip('Edit 06:30'));
    await type(t, field('Edit 06:30'), '06:00');
    await tap(t, button('Update'));
    await tap(t, find.byTooltip('Delete 18:00'));
    await tap(t, button('Save'));
    await waitFor(() async => (await savedTimes())?.join(',') == '06:00,07:45' ? true : null, 'times edited');
    // Only on Mondays and Thursdays: one entry per chosen day
    await tap(t, find.widgetWithText(FilterChip, 'Mon'));
    await tap(t, find.widgetWithText(FilterChip, 'Thu'));
    await type(t, field('Watering time (e.g. 07:00)'), '17:00');
    await tap(t, button('Add'));
    await pumpUntil(t, find.text('Thu 17:00'));
    await tap(t, button('Save'));
    await waitFor(() async => (await savedTimes())?.join(',') == '06:00,07:45,MON 17:00,THU 17:00' ? true : null, 'weekday times added');

    // ── Analytics: history from last week plus today's live readings ──
    final now = DateTime.now();
    for (final ago in [const Duration(hours: 6 * 24 + 22), const Duration(days: 3)]) {
      final iso = now.subtract(ago).toUtc().toIso8601String();
      await db.doc('zones/$zoneId/statsDaily/${iso.substring(0, 10)}').set({
        'hours': {
          iso.substring(11, 13): {
            'temperature': 22, 'humidity': 60, 'moisture': 45,
            'timestamp': Timestamp.fromDate(now.subtract(ago)),
          },
        },
      }, SetOptions(merge: true));
    }
    await t.pageBack();
    await t.pump(const Duration(milliseconds: 500));
    await tap(t, navItem('Analytics'));
    await tap(t, find.text('Phone Zone'));
    await pumpUntil(t, find.byType(LineChart));
    await tap(t, find.text('Today'));
    await pumpUntil(t, find.byType(LineChart));

    // ── Basil has no conditions: Analytics lists it, and setting them from there clears it ──
    await tap(t, find.widgetWithText(ActionChip, 'Basil'));
    await pumpUntil(t, button('Suggest'));
    await type(t, field('Min'), '40');  // the first range is moisture
    await type(t, field('Max'), '60');
    await tap(t, button('Save changes'));
    await waitFor(() async => (await db.collection('plants').where('zoneId', isEqualTo: zoneId).get())
        .docs.single.data()['preferredMoistureMax'] == 60, 'conditions saved');
    await t.pageBack();
    await pumpUntil(t, navItem('Devices'));
    await waitFor(() async {
      await t.pump();
      return find.text('Plants without preferred conditions').evaluate().isEmpty;
    }, 'plant no longer listed');

    // ── Device rename survives live updates ──
    await tap(t, navItem('Devices'));
    await tap(t, find.text(deviceId));
    final nameField = find.byType(TextField).first;
    await type(t, nameField, 'Phone Node');
    await t.pump(const Duration(seconds: 5));  // readings bump lastSync meanwhile
    expect(t.widget<TextField>(nameField).controller!.text, 'Phone Node');
    await tap(t, button('Save changes'));
    await waitFor(() async => (await db.doc('devices/$deviceId').get()).data()?['deviceName'] == 'Phone Node', 'rename');
    await t.pageBack();
    await t.pump(const Duration(milliseconds: 500));

    // ── Delete the account (through the server) ──
    await tap(t, navItem('Profile'));
    await tap(t, find.text('Delete account'));
    await type(t, field('Your password'), 'secret123');
    await tap(t, find.text('Delete account').last);
    await pumpUntil(t, button('Login'), timeout: const Duration(seconds: 40));
    expect(FirebaseAuth.instance.currentUser, isNull);
    expect(await adminCountWhere('zones', 'userId', uid), 0);
    expect(await adminExists('users/$uid'), isFalse);
    expect(await adminCount('zones/$zoneId/statsDaily'), 0);
    expect(await adminCountWhere('devices', 'userId', uid), 0);
    expect(await adminCountWhere('plants', 'zoneId', zoneId), 0);
  });
}
