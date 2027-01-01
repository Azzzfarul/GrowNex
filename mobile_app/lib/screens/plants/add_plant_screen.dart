import 'dart:io';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../models/plant_model.dart';
import '../../models/zone_model.dart';
import '../../services/ai_summary_service.dart';
import '../../services/firestore/plant_service.dart';
import '../../services/photo_service.dart';
import '../../utils/plant_health.dart';
import '../../utils/zone_fit.dart';
import '../../theme.dart';
import '../../widgets/ai_quota_note.dart';
import 'plant_conditions_form.dart';

class AddPlantScreen extends StatefulWidget {
  final String zoneId;
  final String zoneType;

  const AddPlantScreen({
    super.key,
    required this.zoneId,
    this.zoneType = 'indoor',
  });

  @override
  State<AddPlantScreen> createState() => _AddPlantScreenState();
}

class _AddPlantScreenState extends State<AddPlantScreen> with PlantConditionsForm {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  bool _loading = false;

  Map<String, ({Zone zone, List<Plant> plants})> _zonesById = {};
  bool _hintDismissed = false;
  XFile? _photoFile;
  bool _idLoading = false;
  List<PlantMatch>? _idMatches;  // Pl@ntNet guesses for _photoFile; null = not asked yet
  String? _idError;

  @override
  void initState() {
    super.initState();
    _loadSiblingZones();
  }

  // The user's other zones (own and shared) + their plants, for the wrong-zone hint
  Future<void> _loadSiblingZones() async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return;
    try {
      final db = FirebaseFirestore.instance;
      final zonesSnap = await db.collection('zones').where('memberIds', arrayContains: uid).get();
      final map = <String, ({Zone zone, List<Plant> plants})>{};
      for (final zd in zonesSnap.docs) {
        final zone = Zone.fromMap(zd.id, zd.data());
        final ps = await db.collection('plants').where('zoneId', isEqualTo: zd.id).get();
        map[zd.id] = (zone: zone, plants: ps.docs.map((d) => Plant.fromMap(d.id, d.data())).toList());
      }
      if (mounted) setState(() => _zonesById = map);
    } catch (_) {/* hint just won't show */}
  }

  num? _n(TextEditingController c) => num.tryParse(c.text.trim());

  ZoneSuggestion? get _zoneHint {
    if (_hintDismissed || _zonesById.length < 2) return null;
    if (_n(tempMinCtrl) == null && _n(moistureMinCtrl) == null) return null;
    return zoneFitHint(
      moistureMin: _n(moistureMinCtrl), moistureMax: _n(moistureMaxCtrl),
      humidityMin: _n(humidityMinCtrl), humidityMax: _n(humidityMaxCtrl),
      temperatureMin: _n(tempMinCtrl), temperatureMax: _n(tempMaxCtrl),
      lightCondition: lightCondition,
      currentZoneId: widget.zoneId,
      zonesById: _zonesById,
    );
  }

  // No photo yet: pick one (it also becomes the plant photo), then identify it right away
  Future<void> _identifyOrPick() async {
    if (_photoFile == null) await _pickPhoto();
    if (_photoFile != null && mounted) await _identify();
  }

  Future<void> _identify() async {
    final photo = _photoFile;
    if (photo == null) return;
    setState(() { _idLoading = true; _idError = null; });
    final res = await const AiSummaryService().identifyPlant(await photo.readAsBytes());
    if (!mounted) return;
    setState(() { _idLoading = false; _idMatches = res.error == null ? res.matches : null; _idError = res.error; });
  }

  // A Pl@ntNet match fills in the species (and the nickname, if empty), then its conditions
  void _pickMatch(PlantMatch m) {
    setState(() {
      speciesCtrl.text = m.species;
      if (_nameCtrl.text.trim().isEmpty && m.commonName != null) _nameCtrl.text = m.commonName!;
    });
    suggestConditions(widget.zoneType);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    Plant fromForm() => Plant(
      id: PlantService().newPlantRef().id,
      zoneId: widget.zoneId,
      plantName: _nameCtrl.text.trim().isEmpty ? speciesCtrl.text.trim() : _nameCtrl.text.trim(),
      species: speciesCtrl.text.trim(),
      status: 'healthy',
      preferredMoistureMin: double.tryParse(moistureMinCtrl.text.trim()),
      preferredMoistureMax: double.tryParse(moistureMaxCtrl.text.trim()),
      preferredHumidityMin: double.tryParse(humidityMinCtrl.text.trim()),
      preferredHumidityMax: double.tryParse(humidityMaxCtrl.text.trim()),
      preferredTemperatureMin: double.tryParse(tempMinCtrl.text.trim()),
      preferredTemperatureMax: double.tryParse(tempMaxCtrl.text.trim()),
      preferredLightCondition: lightCondition,
      notes: (aiCareNotes != null && aiCareNotes!.trim().isNotEmpty) ? aiCareNotes!.trim() : null,
      createdAt: DateTime.now(),
    );
    if (!hasConditions(fromForm()) && !await _confirmNoConditions()) return;
    if (!mounted) return;
    final plant = fromForm();  // read again: a Suggest may have answered behind the dialog

    setState(() => _loading = true);
    try {
      await PlantService().createPlantWithId(plant);
      if (_photoFile != null) {
        try {
          await PhotoService().uploadPlantPhoto(plant.id, _photoFile!);
        } catch (e) {
          debugPrint('Plant created, but photo upload failed: $e');
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text('Plant created, but the photo upload failed.')),
            );
          }
        }
      }
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      debugPrint('Failed to add plant: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Failed to add plant. Please try again.')));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// Warns before adding a plant nothing can judge. True to add it anyway.
  Future<bool> _confirmNoConditions() async {
    final add = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.warning_amber_rounded),
        title: const Text('No preferred conditions'),
        content: const Text('Without a full min and max range for moisture, humidity or temperature, this plant can’t be '
            'checked against its zone or scored in Analytics. Use Suggest to fill them in with AI, or enter them yourself.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Add anyway')),
          FilledButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Set conditions')),
        ],
      ),
    );
    if (add == false && mounted) conditionsTile.expand();
    return add ?? false;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Add Plant'),
      ),
      body: _buildForm(),
    );
  }

  Widget _buildForm() {
    return Padding(
      padding: const EdgeInsets.all(20),
      child: Form(
        key: _formKey,
        child: ListView(
          children: [
            _buildPhotoPicker(),
            const SizedBox(height: 16),
            TextFormField(
              controller: speciesCtrl,
              decoration: const InputDecoration(labelText: 'Species', hintText: 'e.g. basil'),
              onChanged: (_) => resetSuggestion(),
              validator: (v) => (v == null || v.trim().isEmpty) ? 'Please enter the plant species' : null,
            ),
            const SizedBox(height: 10),
            // The two ways to fill it in: a photo (Pl@ntNet) or a typed name (Suggest)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.tonalIcon(
                  onPressed: _idLoading ? null : _identifyOrPick,
                  icon: _idLoading
                      ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Icon(Icons.image_search),
                  label: Text(_idLoading ? 'Identifying…' : 'Identify from photo'),
                ),
                suggestButton(() => suggestConditions(widget.zoneType)),
              ],
            ),
            const SizedBox(height: 4),
            const Wrap(
              spacing: 12,
              children: [AiQuotaNote('identify', prefix: 'Identify: '), AiQuotaNote('profile', prefix: 'Suggest: ')],
            ),
            if (_idMatches?.isNotEmpty == true) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 4,
                children: [
                  for (final m in _idMatches!)
                    ChoiceChip(
                      selected: speciesCtrl.text.trim() == m.species,
                      onSelected: (_) => _pickMatch(m),
                      label: Text('${m.commonName != null ? '${m.commonName} · ' : ''}${m.species} ${(m.score * 100).round()}%'),
                    ),
                ],
              ),
            ],
            const SizedBox(height: 8),
            _buildSpeciesCaption(),
            // Credit suggested by the Pl@ntNet API terms for free use
            if (_idMatches != null) ...[
              const SizedBox(height: 4),
              Text('Species identification powered by Pl@ntNet (my.plantnet.org)',
                  style: Theme.of(context).textTheme.labelSmall
                      ?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
            ],
            const SizedBox(height: 16),
            TextFormField(
              controller: _nameCtrl,
              decoration: const InputDecoration(labelText: 'Plant nickname (optional)'),
            ),
            const SizedBox(height: 20),
            _buildPreferredConditions(),
            const SizedBox(height: 20),
            if (_zoneHint != null) ...[
              _buildZoneHint(_zoneHint!),
              const SizedBox(height: 16),
            ],
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _loading ? null : _submit,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  child: _loading
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Text('Add plant'),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPhotoPicker() {
    final cs = Theme.of(context).colorScheme;
    return Row(
      children: [
        Container(
          width: 64,
          height: 64,
          decoration: BoxDecoration(
            color: cs.surfaceContainerHighest,
            borderRadius: BorderRadius.circular(14),
          ),
          clipBehavior: Clip.antiAlias,
          child: _photoFile != null
              ? Image.file(File(_photoFile!.path), fit: BoxFit.cover)
              : Icon(Icons.local_florist_outlined, size: 28, color: cs.onSurfaceVariant),
        ),
        const SizedBox(width: 12),
        TextButton(
          onPressed: _pickPhoto,
          child: Text(_photoFile != null ? 'Change photo' : 'Add photo (optional)'),
        ),
      ],
    );
  }

  Future<void> _pickPhoto() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: const Text('Take photo'),
              onTap: () => Navigator.pop(ctx, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Choose from gallery'),
              onTap: () => Navigator.pop(ctx, ImageSource.gallery),
            ),
          ],
        ),
      ),
    );
    if (source == null) return;
    final file = await ImagePicker().pickImage(source: source, maxWidth: 1280, imageQuality: 80);
    if (file != null && mounted) setState(() { _photoFile = file; _idMatches = null; _idError = null; });
  }

  // The one line under the species tools: the latest result, or how to use them.
  // Web: speciesHelper in AddPlantModal, pages/zones/PlantsTab.jsx.
  Widget _buildSpeciesCaption() {
    final suggested = suggestResult(notesAdded: true);
    if (suggested != null) return suggested;
    final matches = _idMatches;
    if (_idError != null) return captionLine(_idError!, Theme.of(context).colorScheme.error);
    if (matches != null && matches.isEmpty) return captionLine('No match. Try a closer, well-lit photo of a leaf or flower.');
    if (matches != null) {
      return matches.first.score < 0.3
          ? captionLine('Low confidence: pick only if one looks right.', AppColors.of(context).warning)
          : captionLine('Pick the match that looks right.');
    }
    return captionLine('Type a name and tap Suggest, or let a photo name it.');
  }

  static const _hintReason = {
    'temperature': 'needs a different temperature range than',
    'light': 'needs a different light level than',
    'humidity': 'prefers a different humidity than',
    'moisture': 'prefers different soil moisture than',
  };

  Widget _buildZoneHint(ZoneSuggestion hint) {
    final tt = Theme.of(context).textTheme;
    final app = AppColors.of(context);
    final reason = _hintReason[hint.reason] ?? 'is a poorer fit for';
    final msg = hint.kind == 'move'
        ? 'This plant $reason this zone’s other plants — "${hint.zone!.zoneName}" is a closer match.'
        : 'This plant $reason this zone’s other plants, and none of your other zones suit it either. '
            'Consider giving it its own zone.';
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: app.warningContainer,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(msg, style: tt.bodyMedium?.copyWith(color: app.onWarningContainer)),
          GestureDetector(
            onTap: () => setState(() => _hintDismissed = true),
            child: Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text('Dismiss',
                  style: tt.labelMedium?.copyWith(color: app.onWarningContainer, decoration: TextDecoration.underline)),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPreferredConditions() {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    // Material (not a decorated Container) so the tile's tap ripple shows, and the theme
    // surface colour so the card isn't white in dark mode.
    return Material(
      color: Theme.of(context).colorScheme.surfaceContainer,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: Theme.of(context).colorScheme.outlineVariant),
      ),
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          tilePadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          leading: Icon(Icons.tune, color: cs.primary),
          controller: conditionsTile,
          title: Text('Preferred growing conditions', style: tt.titleSmall),
          subtitle: Text('Optional — helps compute ideal zone environment', style: tt.labelSmall?.copyWith(color: cs.onSurfaceVariant)),
          children: [
            if (aiApplied) ...[
              Text(
                'AI suggestion — adjust as needed. Different growth stages need different soil '
                'moisture and feeding; revisit these as the plant matures.',
                style: tt.labelSmall?.copyWith(color: cs.primary),
              ),
              const SizedBox(height: 12),
            ],
            ...conditionFields(),
          ],
        ),
      ),
    );
  }
}
