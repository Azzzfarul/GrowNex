import 'package:flutter/material.dart';

import '../../theme.dart';
import '../../utils/support.dart';

// A small rounded label, like the web's .tag
class SupportTag extends StatelessWidget {
  final String label;
  final Color bg, fg;
  const SupportTag(this.label, {super.key, required this.bg, required this.fg});

  // Same colors as the web's StatusTag (components/SupportRequestRow.jsx)
  factory SupportTag.status(BuildContext context, String status) {
    final cs = Theme.of(context).colorScheme;
    final (bg, fg) = switch (status) {
      'in_progress' => (cs.tertiaryContainer, cs.onTertiaryContainer),
      'resolved' => (cs.surfaceContainerHigh, cs.onSurfaceVariant),
      _ => (cs.secondaryContainer, cs.onSecondaryContainer),
    };
    return SupportTag(statusLabels[status] ?? status, bg: bg, fg: fg);
  }

  factory SupportTag.awaiting(BuildContext context, {required bool viewerIsAdmin}) {
    final app = AppColors.of(context);
    return SupportTag(viewerIsAdmin ? 'Awaiting reply' : 'New reply', bg: app.warningContainer, fg: app.onWarningContainer);
  }

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
        child: Text(label, style: Theme.of(context).textTheme.labelSmall?.copyWith(color: fg)),
      );
}
