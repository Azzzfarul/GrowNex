// A Suggest answer that leaves a range out must not keep another species' values.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/models/plant_model.dart';
import 'package:mobile_app/screens/plants/plant_conditions_form.dart';

class _Form extends StatefulWidget {
  const _Form();
  @override
  State<_Form> createState() => _FormState();
}

class _FormState extends State<_Form> with PlantConditionsForm {
  @override
  Widget build(BuildContext context) => const SizedBox();
}

void main() {
  const noHumidity = {
    'preferredMoistureMin': 10, 'preferredMoistureMax': 30,
    'preferredHumidityMin': null, 'preferredHumidityMax': null, 'preferredLightCondition': 'high',
  };

  testWidgets('a range the AI left out is cleared, or keeps the saved value of the same species', (tester) async {
    await tester.pumpWidget(const _Form());
    final f = tester.state<_FormState>(find.byType(_Form));
    f.speciesCtrl.text = 'Cactus';
    f.humidityMinCtrl.text = '50';  // from an earlier Suggest for basil
    f.applyProfile(noHumidity);
    expect([f.moistureMinCtrl.text, f.humidityMinCtrl.text, f.lightCondition], ['10', '', 'high']);

    Plant saved(String species) => Plant(
        id: 'p', zoneId: 'z', plantName: 'P', species: species, status: 'healthy', preferredHumidityMin: 20);
    f.applyProfile(noHumidity, saved: saved('Cactus'));
    expect(f.humidityMinCtrl.text, '20');
    f.applyProfile(noHumidity, saved: saved('Basil'));
    expect(f.humidityMinCtrl.text, '');
  });
}
