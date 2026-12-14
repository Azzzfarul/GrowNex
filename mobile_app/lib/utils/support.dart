import '../models/support_request.dart';

// Help requests: labels, limits and who's waiting on whom. Web: client/src/lib/support.js.
const supportKinds = {'setup': 'Set this up for me', 'problem': 'Report a problem'};
const statusLabels = {'open': 'Open', 'in_progress': 'In progress', 'resolved': 'Resolved'};
const supportLimits = (subject: 120, message: 2000, phone: 30);

// True when the other side wrote last and the request isn't resolved.
bool awaitingReply(SupportRequest r, {required bool viewerIsAdmin}) =>
    r.status != 'resolved' && r.lastMessageFrom == (viewerIsAdmin ? 'customer' : 'admin');
