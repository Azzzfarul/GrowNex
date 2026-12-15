import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../models/support_request.dart';
import '../../services/firestore/support_service.dart';
import '../../utils/support.dart';
import '../notifications/notifications_screen.dart';
import 'support_widgets.dart';

// One help request as a conversation. Admins can reply here too (from a support notification);
// status and assignment are web-only (the admin console). Web: pages/SupportThreadPage.jsx.
class SupportThreadScreen extends StatefulWidget {
  final String requestId;
  const SupportThreadScreen({super.key, required this.requestId});

  @override
  State<SupportThreadScreen> createState() => _SupportThreadScreenState();
}

class _SupportThreadScreenState extends State<SupportThreadScreen> {
  final _svc = SupportService();
  final _reply = TextEditingController();
  late final Stream<SupportRequest?> _request = _svc.watchRequest(widget.requestId);
  late final Stream<List<SupportMessage>> _messages = _svc.watchMessages(widget.requestId);
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _reply.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() { _busy = true; _error = null; });
    final err = await _svc.reply(widget.requestId, _reply.text);
    if (!mounted) return;
    setState(() { _busy = false; _error = err; });
    if (err == null) _reply.clear();
  }

  @override
  Widget build(BuildContext context) {
    final uid = FirebaseAuth.instance.currentUser?.uid ?? '';
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    return StreamBuilder<SupportRequest?>(
      stream: _request,
      builder: (context, reqSnap) {
        final r = reqSnap.data;
        if (r == null) {
          return Scaffold(
            appBar: AppBar(),
            body: Center(
              child: reqSnap.connectionState == ConnectionState.waiting && !reqSnap.hasError
                  ? const CircularProgressIndicator()
                  : Text("This request isn't available.", style: TextStyle(color: cs.onSurfaceVariant)),
            ),
          );
        }
        final staffView = r.userId != uid;
        return Scaffold(
          appBar: AppBar(title: Text(r.subject, maxLines: 1, overflow: TextOverflow.ellipsis)),
          body: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
              child: Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                SupportTag.status(context, r.status),
                Text([supportKinds[r.kind] ?? r.kind, ?r.zoneName, if (staffView) r.userEmail, if (staffView) ?r.phone]
                    .join(' · '),
                    style: tt.bodySmall?.copyWith(color: cs.onSurfaceVariant)),
              ]),
            ),
            Expanded(
              child: StreamBuilder<List<SupportMessage>>(
                stream: _messages,
                builder: (context, snap) {
                  final msgs = snap.data ?? [];
                  return ListView.builder(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    itemCount: msgs.length,
                    itemBuilder: (context, i) {
                      final m = msgs[i];
                      final mine = m.authorId == uid;
                      final who = m.fromAdmin
                          ? (staffView ? 'GrowNex support · ${m.authorEmail}' : 'GrowNex support')
                          : (mine ? 'You' : m.authorEmail);
                      return Align(
                        alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.8),
                          margin: const EdgeInsets.symmetric(vertical: 4),
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          decoration: BoxDecoration(
                            color: mine ? cs.primaryContainer : cs.surfaceContainerHigh,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text('$who · ${NotificationsScreen.relative(m.createdAt)}',
                                style: tt.labelSmall?.copyWith(
                                    color: mine ? cs.onPrimaryContainer : cs.onSurfaceVariant)),
                            const SizedBox(height: 4),
                            Text(m.text,
                                style: tt.bodyMedium?.copyWith(color: mine ? cs.onPrimaryContainer : cs.onSurface)),
                          ]),
                        ),
                      );
                    },
                  );
                },
              ),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
                child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                  Expanded(
                    child: TextField(
                      controller: _reply,
                      maxLength: supportLimits.message,
                      minLines: 1,
                      maxLines: 4,
                      onChanged: (_) => setState(() {}),
                      decoration: InputDecoration(
                        labelText: 'Reply',
                        border: const OutlineInputBorder(),
                        counterText: '',
                        errorText: _error,
                        helperText: !staffView && r.status == 'resolved' ? 'Replying reopens this request.' : null,
                      ),
                    ),
                  ),
                  IconButton.filled(
                    tooltip: 'Send',
                    onPressed: _busy || _reply.text.trim().isEmpty ? null : _send,
                    icon: const Icon(Icons.send),
                  ),
                ]),
              ),
            ),
          ]),
        );
      },
    );
  }
}
