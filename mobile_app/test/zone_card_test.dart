// The dashboard zone card shows only the sensors the zone's board has fitted.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/models/zone_model.dart';
import 'package:mobile_app/theme.dart';
import 'package:mobile_app/utils/modules.dart';
import 'package:mobile_app/widgets/zone_card_widget.dart';

void main() {
  // Every reading has a value, so an unfitted sensor's old one must be hidden too.
  Future<void> show(WidgetTester tester, Sensors sensors, {num? moisture = 54}) => tester.pumpWidget(MaterialApp(
        theme: buildTheme(Brightness.light),
        home: Scaffold(
          body: ZoneCardWidget(
            zone: Zone(
              id: 'z', userId: 'u', zoneName: 'Z', zoneType: 'indoor', status: 'healthy', deviceId: 'ESP32-A',
              latestTemp: 28, latestHumid: 66, latestLight: 71, latestMoisture: moisture, sensors: sensors,
            ),
            onViewDetails: () {},
          ),
        ),
      ));

  testWidgets('unfitted sensors are hidden, even with an old reading', (tester) async {
    await show(tester, (moisture: true, climate: false, light: false));
    expect(find.text('54%'), findsOneWidget);
    for (final label in ['Temp', 'Humidity', 'Light']) {
      expect(find.text(label), findsNothing);
    }
  });

  testWidgets('a fitted sensor with no reading keeps its place', (tester) async {
    await show(tester, allSensors, moisture: null);
    expect(find.text('Moisture'), findsOneWidget);
    expect(find.text('--%'), findsOneWidget);
  });

  testWidgets('a board with no sensors says so', (tester) async {
    await show(tester, (moisture: false, climate: false, light: false));
    expect(find.text('No sensors fitted.'), findsOneWidget);
  });
}
