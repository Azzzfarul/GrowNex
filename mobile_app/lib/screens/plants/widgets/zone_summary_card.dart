import 'package:flutter/material.dart';

import '../../../models/plant_model.dart';
import '../../../models/zone_model.dart';
import '../../../services/firestore/plant_service.dart';
import '../../../widgets/status_label.dart';

class ZoneSummaryCard extends StatefulWidget {
  final Zone zone;
  final VoidCallback onTap;

  const ZoneSummaryCard({super.key, required this.zone, required this.onTap});

  @override
  State<ZoneSummaryCard> createState() => _ZoneSummaryCardState();
}

class _ZoneSummaryCardState extends State<ZoneSummaryCard> {
  late final Stream<List<Plant>> _plantsStream;

  @override
  void initState() {
    super.initState();
    _plantsStream = PlantService().watchPlantsByZone(widget.zone.id);
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;

    return StreamBuilder<List<Plant>>(
      stream: _plantsStream,
      builder: (context, snapshot) {
        final tt = Theme.of(context).textTheme;
        final plantCount = snapshot.data?.length ?? 0;
        final hasDevice = widget.zone.deviceId?.isNotEmpty ?? false;
        final deviceOffline = hasDevice && widget.zone.deviceOnline == false;
        // Same two labels as the web Plants page: the zone's health, and its board's connection.
        final (connLabel, connIcon, connFg, connBg) = !hasDevice
            ? ('No device', Icons.link_off, cs.onSurfaceVariant, cs.surfaceContainerHigh)
            : deviceOffline
                ? ('Offline', Icons.wifi_off, cs.onErrorContainer, cs.errorContainer)
                : ('Connected', Icons.wifi, cs.onPrimaryContainer, cs.primaryContainer);
        final s = widget.zone.sensors; // only the fitted ones are shown
        String reading(num? v, String unit) => deviceOffline || v == null ? '--' : '$v$unit';

        return Card(
          margin: const EdgeInsets.only(bottom: 16),
          child: InkWell(
            onTap: widget.onTap,
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(widget.zone.zoneName, style: tt.titleMedium),
                      ),
                      StatusLabel(widget.zone.status),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      _badge(cs, Icons.local_florist_outlined, '$plantCount plant${plantCount == 1 ? '' : 's'}',
                          cs.onSurfaceVariant, cs.surfaceContainerHigh),
                      _badge(cs, connIcon, connLabel, connFg, connBg),
                    ],
                  ),
                  if (hasDevice && (s.climate || s.moisture || s.light)) ...[
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        if (s.climate) Expanded(child: _sensorInfo(cs, 'Temp', reading(widget.zone.latestTemp, '°C'))),
                        if (s.climate) Expanded(child: _sensorInfo(cs, 'Humid', reading(widget.zone.latestHumid, '%'))),
                        if (s.moisture) Expanded(child: _sensorInfo(cs, 'Moisture', reading(widget.zone.latestMoisture, '%'))),
                        if (s.light) Expanded(child: _sensorInfo(cs, 'Light', reading(widget.zone.latestLight, '%'))),
                      ],
                    ),
                  ],
                  const SizedBox(height: 10),
                  Text(
                    !hasDevice
                        ? 'Assign a device to see readings.'
                        : deviceOffline
                            ? 'Device is offline.'
                            : (widget.zone.alertSummary ?? 'Waiting for the first reading.'),
                    style: TextStyle(color: cs.onSurfaceVariant),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _badge(ColorScheme cs, IconData icon, String label, Color textColor, Color bgColor) {
    final tt = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: bgColor, borderRadius: BorderRadius.circular(8)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: textColor),
          const SizedBox(width: 4),
          Text(label, style: tt.labelMedium?.copyWith(color: textColor)),
        ],
      ),
    );
  }

  Widget _sensorInfo(ColorScheme cs, String label, String value) {
    final tt = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: tt.bodySmall?.copyWith(color: cs.onSurfaceVariant)),
        const SizedBox(height: 4),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w500)),
      ],
    );
  }
}
