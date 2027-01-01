import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../models/plant_model.dart';
import '../../services/ai_summary_service.dart';
import '../../theme.dart';

/// The species and preferred-conditions fields of the add-plant and plant-detail screens, and the
/// AI "Suggest" that fills them in. Web: usePlantSuggest + ConditionFields in PlantsTab.jsx.
mixin PlantConditionsForm<T extends StatefulWidget> on State<T> {
  final speciesCtrl = TextEditingController();
  final moistureMinCtrl = TextEditingController();
  final moistureMaxCtrl = TextEditingController();
  final humidityMinCtrl = TextEditingController();
  final humidityMaxCtrl = TextEditingController();
  final tempMinCtrl = TextEditingController();
  final tempMaxCtrl = TextEditingController();
  final conditionsTile = ExpansibleController();  // the "Preferred growing conditions" tile
  String? lightCondition;

  bool aiLoading = false;
  String aiSource = '';           // '' | 'ai' | 'cache' | 'fallback' | 'error'
  String? aiReason;               // why it fell back: 'limit' | 'disabled' | 'error'
  String? aiCommonName;
  String aiConfidence = 'high';
  String? aiCareNotes;
  int _suggestSeq = 0;  // only the latest Suggest's answer is applied

  bool get aiApplied => aiSource == 'ai' || aiSource == 'cache';

  @override
  void dispose() {
    for (final c in [speciesCtrl, moistureMinCtrl, moistureMaxCtrl, humidityMinCtrl, humidityMaxCtrl, tempMinCtrl, tempMaxCtrl]) {
      c.dispose();
    }
    conditionsTile.dispose();
    super.dispose();
  }

  /// Fills in an AI profile. A range it left out must not keep what an earlier Suggest filled in for
  /// another species: it's cleared, or back to the [saved] plant's value if that's the same species.
  void applyProfile(Map<String, dynamic> p, {Plant? saved}) {
    final old = saved?.species == speciesCtrl.text.trim() ? saved : null;
    void fill(TextEditingController c, dynamic v, num? old) => c.text = (v is num ? v : old)?.toString() ?? '';
    fill(moistureMinCtrl, p['preferredMoistureMin'], old?.preferredMoistureMin);
    fill(moistureMaxCtrl, p['preferredMoistureMax'], old?.preferredMoistureMax);
    fill(humidityMinCtrl, p['preferredHumidityMin'], old?.preferredHumidityMin);
    fill(humidityMaxCtrl, p['preferredHumidityMax'], old?.preferredHumidityMax);
    fill(tempMinCtrl, p['preferredTemperatureMin'], old?.preferredTemperatureMin);
    fill(tempMaxCtrl, p['preferredTemperatureMax'], old?.preferredTemperatureMax);
    final light = p['preferredLightCondition'];
    lightCondition = ['low', 'medium', 'high'].contains(light) ? light as String : old?.preferredLightCondition;
  }

  /// Suggests conditions for the typed species. [onCareNotes] gets the AI's care tips.
  Future<void> suggestConditions(String zoneType, {Plant? saved, void Function(String)? onCareNotes}) async {
    final species = speciesCtrl.text.trim();
    if (species.length < 3) return;
    final seq = ++_suggestSeq;
    setState(() { aiLoading = true; aiReason = null; });
    try {
      final res = await const AiSummaryService().fetchPlantProfile({'species': species, 'zoneType': zoneType});
      final p = res.profile;
      // A newer pick, Suggest or edit of the species replaced this one: its answer would
      // save another plant's conditions under this species.
      if (!mounted || seq != _suggestSeq) return;
      setState(() {
        aiSource = res.source;
        aiReason = res.reason;
        if (p != null) {
          applyProfile(p, saved: saved);
          aiCommonName = p['commonName'] as String?;
          aiConfidence = (p['confidence'] as String?) ?? 'high';
          aiCareNotes = p['careNotes'] as String?;
          if (aiCareNotes?.trim().isNotEmpty == true) onCareNotes?.call(aiCareNotes!.trim());
        }
      });
      if (p != null) conditionsTile.expand();
    } finally {
      if (mounted && seq == _suggestSeq) setState(() => aiLoading = false);
    }
  }

  /// The species was edited: an answer still on its way is for the old one.
  void resetSuggestion() => setState(() {
        aiSource = '';
        aiReason = null;
        aiCommonName = null;
        aiCareNotes = null;
        _suggestSeq++;
        aiLoading = false;
      });

  Widget suggestButton(VoidCallback onPressed) => FilledButton.tonalIcon(
        onPressed: aiLoading || speciesCtrl.text.trim().length < 3 ? null : onPressed,
        icon: aiLoading
            ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
            : const Icon(Icons.auto_awesome),
        label: const Text('Suggest'),
      );

  /// A caption line under the species tools.
  Text captionLine(String text, [Color? color]) => Text(text,
      style: Theme.of(context).textTheme.bodySmall?.copyWith(color: color ?? Theme.of(context).colorScheme.onSurfaceVariant));

  /// What the last Suggest did, or null before one.
  Widget? suggestResult({required bool notesAdded, String? next}) {
    final cs = Theme.of(context).colorScheme;
    if (aiReason == 'limit') return captionLine('${aiFallbackMessage('limit')} Enter the conditions manually.', cs.error);
    if (aiSource == 'fallback' || aiSource == 'error') {
      return captionLine('Couldn’t fetch suggestions. Enter the conditions manually.');
    }
    if (!aiApplied) return null;
    return Wrap(
      children: [
        if (aiCommonName != null && aiCommonName!.trim().isNotEmpty)
          Text('Interpreted as $aiCommonName. ', style: Theme.of(context).textTheme.labelMedium?.copyWith(color: cs.onSurface)),
        if (aiConfidence == 'low') captionLine('Low-confidence guess, so double-check these. ', AppColors.of(context).warning),
        if (notesAdded && aiCareNotes?.trim().isNotEmpty == true) captionLine('Care tips added to Notes. '),
        if (next != null) captionLine(next),
      ],
    );
  }

  List<Widget> conditionFields() => [
        _rangeRow('Moisture (%)', moistureMinCtrl, moistureMaxCtrl),
        const SizedBox(height: 12),
        _rangeRow('Humidity (%)', humidityMinCtrl, humidityMaxCtrl),
        const SizedBox(height: 12),
        _rangeRow('Temperature (°C)', tempMinCtrl, tempMaxCtrl),
        const SizedBox(height: 12),
        _lightDropdown(),
      ];

  Widget _rangeRow(String label, TextEditingController minCtrl, TextEditingController maxCtrl) {
    final tt = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: tt.labelLarge),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(child: _numField('Min', minCtrl)),
            const Padding(padding: EdgeInsets.symmetric(horizontal: 8), child: Text('–', style: TextStyle(fontWeight: FontWeight.w500))),
            Expanded(child: _numField('Max', maxCtrl)),
          ],
        ),
      ],
    );
  }

  Widget _numField(String hint, TextEditingController ctrl) {
    return TextField(
      controller: ctrl,
      keyboardType: const TextInputType.numberWithOptions(decimal: true),
      inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'^\d*\.?\d*'))],
      onChanged: (_) => setState(() {}),
      decoration: InputDecoration(
        hintText: hint,
        border: const OutlineInputBorder(),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      ),
    );
  }

  Widget _lightDropdown() {
    final tt = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Light condition', style: tt.labelLarge),
        const SizedBox(height: 6),
        DropdownButtonFormField<String?>(
          initialValue: lightCondition,
          decoration: const InputDecoration(
            border: OutlineInputBorder(),
            contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          ),
          items: const [
            DropdownMenuItem(value: null, child: Text('Not specified')),
            DropdownMenuItem(value: 'low', child: Text('Low')),
            DropdownMenuItem(value: 'medium', child: Text('Medium')),
            DropdownMenuItem(value: 'high', child: Text('High')),
          ],
          onChanged: (v) => setState(() => lightCondition = v),
        ),
      ],
    );
  }
}
