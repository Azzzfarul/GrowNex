import 'package:flutter/material.dart';

import '../services/ai_summary_service.dart';

/// "12 of 40 left today" next to an AI button; kind: summary | plan | profile | identify | diagnosis.
/// [prefix] names the feature when one line holds several (e.g. "Suggest: ").
/// Loads today's counts the first time one is shown. Web: components/AiQuotaNote.jsx.
class AiQuotaNote extends StatefulWidget {
  final String kind;
  final String prefix;
  const AiQuotaNote(this.kind, {super.key, this.prefix = ''});

  @override
  State<AiQuotaNote> createState() => _AiQuotaNoteState();
}

class _AiQuotaNoteState extends State<AiQuotaNote> {
  @override
  void initState() {
    super.initState();
    if (aiUsage.value == null) const AiSummaryService().refreshUsage();
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    return ValueListenableBuilder<AiUsage?>(
      valueListenable: aiUsage,
      builder: (context, usage, _) {
        final left = usage?.left(widget.kind);
        if (left == null) return const SizedBox.shrink();
        final text = left > 0
            ? '$left of ${usage!.limits[widget.kind]} left today'
            : 'daily limit reached, resets at ${TimeOfDay.fromDateTime(aiResetAt()).format(context)}';
        return Text(
          widget.prefix.isEmpty ? text[0].toUpperCase() + text.substring(1) : '${widget.prefix}$text',
          style: tt.bodySmall?.copyWith(color: left > 0 ? cs.onSurfaceVariant : cs.error),
        );
      },
    );
  }
}
