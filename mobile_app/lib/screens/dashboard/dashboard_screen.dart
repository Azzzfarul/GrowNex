import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../models/zone_model.dart';
import '../../services/firestore/zone_service.dart';
import '../../utils/analytics.dart';
import '../../widgets/zone_card_widget.dart';
import '../plants/zone_detail/zone_detail_screen.dart';
import '../../theme.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  static const _contentPadding = EdgeInsets.all(20);
  late final Stream<List<Zone>> _zonesStream;
  String? _filter; // a zoneBucket value, or null for every zone

  @override
  void initState() {
    super.initState();
    final authUser = FirebaseAuth.instance.currentUser;
    _zonesStream = authUser != null
        ? ZoneService().watchZones(authUser.uid)
        : const Stream.empty();
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null) {
      return const Center(child: Text('Please sign in to see your dashboard.'));
    }

    return StreamBuilder<List<Zone>>(
      stream: _zonesStream,
      builder: (context, snapshot) {
        final app = AppColors.of(context);
        final tt = Theme.of(context).textTheme;
        if (snapshot.hasError) {
          return Center(child: Text('Unable to load dashboard: ${snapshot.error}'));
        }
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }

        final zones = snapshot.data ?? [];
        // The four tiles add up to the zone count (zoneBucket puts each zone in one). Web: DashboardPage TILES.
        final tiles = [
          (key: 'healthy', label: 'Healthy', icon: Icons.check_circle, bg: cs.primaryContainer, fg: cs.onPrimaryContainer),
          (key: 'attention', label: 'Need attention', icon: Icons.warning_rounded, bg: app.warningContainer, fg: app.onWarningContainer),
          (key: 'offline', label: 'Offline', icon: Icons.cloud_off, bg: cs.errorContainer, fg: cs.onErrorContainer),
          (key: 'setup', label: 'Not set up', icon: Icons.pending_outlined, bg: cs.secondaryContainer, fg: cs.onSecondaryContainer),
        ];
        final counts = {for (final t in tiles) t.key: 0};
        for (final z in zones) {
          counts[zoneBucket(z)] = counts[zoneBucket(z)]! + 1;
        }
        final shown = _filter == null ? zones : zones.where((z) => zoneBucket(z) == _filter).toList();
        final filterLabel = tiles.where((t) => t.key == _filter).firstOrNull?.label;

        return SingleChildScrollView(
          padding: _contentPadding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Here is today\'s plant performance overview.',
                  style: TextStyle(color: cs.onSurfaceVariant)),
              const SizedBox(height: 24),
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 2.1,
                children: [
                  for (final t in tiles)
                    _buildSummaryCard(t.label, counts[t.key]!, t.icon, t.bg, t.fg,
                        selected: _filter == t.key,
                        onTap: () => setState(() => _filter = _filter == t.key ? null : t.key)),
                ],
              ),
              const SizedBox(height: 24),
              if (zones.isEmpty)
                _buildEmptyState(cs)
              else ...[
                Row(
                  children: [
                    Expanded(
                      child: Text('${filterLabel != null ? '$filterLabel zones' : 'Zone overview'} · ${shown.length} of ${zones.length}',
                          style: tt.titleMedium),
                    ),
                    if (_filter != null)
                      TextButton.icon(
                        onPressed: () => setState(() => _filter = null),
                        icon: const Icon(Icons.close, size: 18),
                        label: const Text('Show all'),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                if (shown.isEmpty)
                  Text('No zones here right now.', style: TextStyle(color: cs.onSurfaceVariant)),
                ...shown.map((zone) => ZoneCardWidget(
                      zone: zone,
                      onViewDetails: () {
                        Navigator.push(context, MaterialPageRoute(builder: (_) => ZoneDetailScreen(zoneId: zone.id)));
                      },
                    )),
              ],
            ],
          ),
        );
      },
    );
  }

  // Tonal M3 tile (same as the web dashboard's summary tiles): tinted when it has zones; tap to filter.
  Widget _buildSummaryCard(String title, int count, IconData icon, Color bg, Color fg,
      {required bool selected, required VoidCallback onTap}) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    final tileBg = count > 0 ? bg : cs.surfaceContainerHigh;
    final tileFg = count > 0 ? fg : cs.onSurface;
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: tileBg,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: selected ? BorderSide(color: cs.primary, width: 2) : BorderSide.none,
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: Row(
              children: [
                Icon(icon, color: tileFg, size: 26),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('$count', style: tt.headlineSmall?.copyWith(color: tileFg, height: 1)),
                      const SizedBox(height: 2),
                      Text(title, style: tt.labelMedium?.copyWith(color: tileFg), maxLines: 1, overflow: TextOverflow.ellipsis),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildEmptyState(ColorScheme cs) {
    return Card(
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(18),
        child: Text(
          'No zones found yet. Add a zone first, then the dashboard will show the latest sensor summaries and alerts.',
          style: TextStyle(color: cs.onSurfaceVariant),
        ),
      ),
    );
  }
}
