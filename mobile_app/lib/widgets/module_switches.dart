import 'package:flutter/material.dart';

import '../utils/modules.dart';

/// The fitted parts of a sensor node as switches, grouped Actuators / Sensors.
/// values: Device.modules plus edits; onChanged(key, on). Web: components/ModuleList.jsx.
class ModuleSwitches extends StatelessWidget {
  final Map<String, bool> values;
  final void Function(String key, bool on) onChanged;
  const ModuleSwitches({super.key, required this.values, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final group in ['Actuators', 'Sensors']) ...[
          Padding(
            padding: const EdgeInsets.only(top: 8, bottom: 2),
            child: Text(group, style: tt.labelMedium?.copyWith(color: cs.onSurfaceVariant)),
          ),
          for (final m in fittedModules.where((m) => m.group == group))
            Row(
              children: [
                Icon(m.icon, color: cs.primary, size: 20),
                const SizedBox(width: 10),
                Expanded(child: Text(m.label, style: tt.bodyMedium)),
                Switch(value: values[m.key] ?? m.fitted, onChanged: (v) => onChanged(m.key, v)),
              ],
            ),
        ],
      ],
    );
  }
}
