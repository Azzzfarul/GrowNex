import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../models/support_request.dart';
import '../../models/zone_model.dart';
import '../../services/firestore/support_service.dart';
import '../../services/firestore/zone_service.dart';
import '../../utils/support.dart';
import '../notifications/notifications_screen.dart';
import 'support_thread_screen.dart';
import 'support_widgets.dart';

// The customer's help requests. Web: pages/HelpPage.jsx.
class HelpScreen extends StatelessWidget {
  const HelpScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final uid = FirebaseAuth.instance.currentUser?.uid ?? '';
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Help & support')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _newRequest(context),
        icon: const Icon(Icons.add),
        label: const Text('New request'),
      ),
      body: StreamBuilder<List<SupportRequest>>(
        stream: SupportService().watchMine(uid),
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting && !snap.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          final items = snap.data ?? [];
          if (items.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(32),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Icon(Icons.support_agent, size: 48, color: cs.onSurfaceVariant),
                  const SizedBox(height: 12),
                  Text('No requests yet', style: tt.titleMedium),
                  const SizedBox(height: 4),
                  Text('We can set up your boards and plants for you, or look into anything that isn\'t working.',
                      textAlign: TextAlign.center, style: tt.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
                ]),
              ),
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.only(bottom: 88),
            itemCount: items.length,
            separatorBuilder: (_, _) => Divider(height: 1, color: cs.outlineVariant.withValues(alpha: 0.4)),
            itemBuilder: (context, i) {
              final r = items[i];
              return ListTile(
                leading: CircleAvatar(
                  backgroundColor: cs.secondaryContainer,
                  foregroundColor: cs.onSecondaryContainer,
                  child: Icon(r.kind == 'setup' ? Icons.build_outlined : Icons.report_outlined),
                ),
                title: Text(r.subject, maxLines: 1, overflow: TextOverflow.ellipsis),
                subtitle: Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Wrap(spacing: 6, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                    SupportTag.status(context, r.status),
                    if (awaitingReply(r, viewerIsAdmin: false)) SupportTag.awaiting(context, viewerIsAdmin: false),
                    Text([supportKinds[r.kind] ?? r.kind, ?r.zoneName, NotificationsScreen.relative(r.lastMessageAt)]
                        .where((s) => s.isNotEmpty)
                        .join(' · ')),
                  ]),
                ),
                onTap: () => Navigator.push(
                    context, MaterialPageRoute(builder: (_) => SupportThreadScreen(requestId: r.id))),
              );
            },
          );
        },
      ),
    );
  }

  Future<void> _newRequest(BuildContext context) async {
    final id = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => const _NewRequestSheet(),
    );
    if (id != null && context.mounted) {
      Navigator.push(context, MaterialPageRoute(builder: (_) => SupportThreadScreen(requestId: id)));
    }
  }
}

class _NewRequestSheet extends StatefulWidget {
  const _NewRequestSheet();

  @override
  State<_NewRequestSheet> createState() => _NewRequestSheetState();
}

class _NewRequestSheetState extends State<_NewRequestSheet> {
  final _subject = TextEditingController();
  final _message = TextEditingController();
  final _phone = TextEditingController();
  // Once, not in build(): every keystroke rebuilds the sheet, and a new stream would re-listen each time
  late final _zones = ZoneService().watchZones(FirebaseAuth.instance.currentUser?.uid ?? '');
  String _kind = 'setup';
  String? _zoneId;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _subject.dispose();
    _message.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() { _busy = true; _error = null; });
    final r = await SupportService().create(
      kind: _kind,
      zoneId: _zoneId,
      subject: _subject.text,
      message: _message.text,
      phone: _phone.text,
    );
    if (!mounted) return;
    if (r.error != null) {
      setState(() { _busy = false; _error = r.error; });
    } else {
      Navigator.pop(context, r.id);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Padding(
      padding: EdgeInsets.fromLTRB(24, 0, 24, 24 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Text('Ask GrowNex for help', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 16),
          SegmentedButton<String>(
            segments: [for (final e in supportKinds.entries) ButtonSegment(value: e.key, label: Text(e.value))],
            selected: {_kind},
            onSelectionChanged: (s) => setState(() => _kind = s.first),
          ),
          const SizedBox(height: 16),
          StreamBuilder<List<Zone>>(
            stream: _zones,
            builder: (context, snap) => DropdownButtonFormField<String?>(
              initialValue: _zoneId,
              decoration: const InputDecoration(labelText: 'Zone (optional)', border: OutlineInputBorder()),
              items: [
                const DropdownMenuItem(value: null, child: Text('No particular zone')),
                for (final z in snap.data ?? <Zone>[]) DropdownMenuItem(value: z.id, child: Text(z.zoneName)),
              ],
              onChanged: (v) => setState(() => _zoneId = v),
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _subject,
            maxLength: supportLimits.subject,
            decoration: const InputDecoration(labelText: 'Subject', border: OutlineInputBorder()),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _message,
            maxLength: supportLimits.message,
            minLines: 3,
            maxLines: 6,
            decoration: InputDecoration(
              labelText: "What's going on?",
              helperText: _kind == 'setup' ? 'Which boards and plants, and where they are.' : 'What you expected, and what happens instead.',
              border: const OutlineInputBorder(),
            ),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _phone,
            maxLength: supportLimits.phone,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(
                labelText: 'Phone (optional)', helperText: "If you'd rather we call you.", border: OutlineInputBorder()),
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(_error!, style: TextStyle(color: cs.error)),
            ),
          const SizedBox(height: 16),
          Align(
            alignment: Alignment.centerRight,
            child: FilledButton(
              onPressed: _busy || _subject.text.trim().isEmpty || _message.text.trim().isEmpty ? null : _send,
              child: Text(_busy ? 'Sending…' : 'Send'),
            ),
          ),
        ]),
      ),
    );
  }
}
