# Graph Report - GrowNex  (2026-12-15)

## Corpus Check
- 233 files · ~155,439 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 71 file(s) not represented in the graph (top: (none) 17, .xcconfig 8, .xml 7)
- WARNING: 71 of 316 files seen (22%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 2677 nodes · 5103 edges · 140 communities (121 shown, 19 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 188 edges (avg confidence: 0.92)
- Token cost: 469,489 input · 0 output

## Graph Freshness
- Built from commit: `592addb5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- profile_screen.dart
- mqttBridge.js
- isAdmin
- Mobile Analytics Utils
- simulator.js
- Mobile Add Plant Screen
- Mobile Zone Overview & Camera
- Mobile Analytics Screen
- Apple Platform Runners
- add_device_screen.dart
- ESP32 Firmware (Node + Cam)
- Mobile Automation Tab
- Mobile Plant Detail
- Web Client Deps & Tailwind
- schedules.dart
- lib.test.js
- Linux Flutter Runner
- Mobile Zone Fit
- plant_diagnosis_model.dart
- Mobile Push & Notifications UI
- aiAnalytics.js
- Mobile Zone Model
- Mobile Monitoring Tab
- Mobile pubspec Dependencies
- Mobile Integration Test
- zone_summary_card.dart
- Mobile AI Summary Service
- string
- Mobile Device Detail
- Mobile Auth Service
- win32_window.cpp
- Mobile Device Service
- Mobile Plant Model
- server/package.json
- logic_test.dart
- devices_screen.dart
- status_label.dart
- Mobile Edit Profile
- Mobile Plant Health
- OverviewTab.jsx
- AddPlantModal
- integration.test.js
- Point
- help_screen.dart
- Mobile Zone Detail Screen
- Mobile Photo Service
- notify
- Docker Compose Setup
- device_model.dart
- Simulator Package Config
- register_screen.dart
- Mobile Automation Config Model
- Mobile Sensor Reading Model
- react
- DashboardPage.jsx
- support_thread_screen.dart
- package:firebase_auth/firebase_auth.dart
- Mobile Notification Model
- App.jsx
- AdminUserPage.jsx
- Desktop CMake Build
- support_request.dart
- Win32 Window Content
- One "hero" soil sensor per zone, unlimited plants
- unit.test.js
- FlutterWindow
- Flutter Web Manifest
- aiVision.js
- Windows Plugin Registrant
- mqttBridge.js (sole MQTT speaker)
- GrowNex
- auth_text_field.dart
- support_service.dart
- DeviceDetailPage.jsx
- Admin accounts and support requests
- support_widgets.dart
- dotenv
- Dart Analyzer Config
- plant_diagnosis_card.dart
- plant_diagnosis_model.dart
- diagnosis_service.dart
- Sim Camera Morning Frame
- Sim Camera Night Frame
- routes/support.js
- README.md
- Sim Camera Midday Frame
- Sim Camera Evening Frame
- Android MainActivity
- HTML Shells
- Mobile API Config
- support.dart
- CLAUDE.md
- healthScoreForPlant
- AI features (routes/ai.js)
- Setup
- schedules.js
- package:cloud_firestore/cloud_firestore.dart
- main.dart
- visionEval.js
- PlantsTab.jsx
- Vision evaluation
- root_screen.dart
- AnalyticsPage.jsx
- State
- Labelling guide
- zones/{zoneId} collection
- Plant health image diagnosis: design
- _ScheduleListState
- ai.js
- lib.test.js
- plant_diagnosis.dart
- status_label.dart
- zoneVisualCheck.js
- Review Focus
- app_bottom_nav.dart
- useAuth
- .MessageHandler
- .MessageHandler
- zone_service.dart
- routes/support.js
- Architecture
- ../utils/modules.dart
- FlutterWindow::OnDestroy
- package:flutter/material.dart
- AddPlantScreen
- AutomationTab
- .Create
- zoneFit.js
- CLAUDE.md

## God Nodes (most connected - your core abstractions)
1. `Icon()` - 94 edges
2. `AnalyticsPage()` - 52 edges
3. `useAuth()` - 50 edges
4. `TextField()` - 40 edges
5. `react` - 38 edges
6. `Loading()` - 32 edges
7. `Dialog()` - 29 edges
8. `react-router-dom` - 29 edges
9. `Win32Window` - 27 edges
10. `App()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Global Constraints` --references--> `downscaleToJpeg()`  [INFERRED]
  docs/superpowers/plans/2026-11-16-plant-image-diagnosis.md → web_dashboard/client/src/lib/photoUpload.js
- `Evaluation` --references--> `downscaleToJpeg()`  [INFERRED]
  docs/superpowers/specs/2026-11-16-plant-image-diagnosis-design.md → web_dashboard/client/src/lib/photoUpload.js
- `How support requests are written *(my call)*` --references--> `notify()`  [INFERRED]
  docs/superpowers/specs/2026-12-14-admin-and-support-design.md → web_dashboard/server/src/services/notifications.js
- `Constraints` --references--> `validatePlan()`  [INFERRED]
  docs/superpowers/specs/2026-11-16-plant-image-diagnosis-design.md → web_dashboard/server/src/services/aiAnalytics.js
- `Left to the builder` --references--> `listUsers()`  [INFERRED]
  docs/superpowers/specs/2026-12-14-admin-and-support-design.md → web_dashboard/client/src/lib/adminApi.js

## Import Cycles
- None detected.

## Communities (140 total, 19 thin omitted)

### Community 0 - "profile_screen.dart"
Cohesion: 0.04
Nodes (39): _AiUsageCard, _AiUsageCardState, createState, _email, _features, icon, initState, _loadingProfile (+31 more)

### Community 1 - "mqttBridge.js"
Cohesion: 0.06
Nodes (66): Actuators and automation (`mqttBridge.js`), Task 2: Server (bridge, AI prompt, seed, sandbox), Server, bucket, db, fourHourBucketId(), saveZoneSnapshot(), ACTUATOR_LABEL (+58 more)

### Community 2 - "isAdmin"
Cohesion: 0.13
Nodes (25): Review Focus, Task 10: Docs, graph and full verification, Task 1: Admin role foundation (server), Task 2: Security rules for admins and support requests, Task 3: Admins in the AI and member routes, Task 4: Support requests (server), Task 5: Account deletion service and admin routes, Task 9: Mobile: Help, support threads and notifications (+17 more)

### Community 3 - "Mobile Analytics Utils"
Cohesion: 0.03
Nodes (67): above, avgPref, b, below, buckets, buildOverviewSummary, checked, compliancePercent (+59 more)

### Community 4 - "simulator.js"
Cohesion: 0.11
Nodes (22): applyRelays(), broker, brokerConfig(), clamp(), clients(), connect(), currentBucket(), fail() (+14 more)

### Community 5 - "Mobile Add Plant Screen"
Cohesion: 0.04
Nodes (47): _aiApplied, _aiCareNotes, _aiCommonName, _aiConfidence, _aiLoading, _aiReason, _aiSource, build (+39 more)

### Community 6 - "Mobile Zone Overview & Camera"
Cohesion: 0.04
Nodes (45): _add, _assign, _assignedDeviceStream, _assignLoading, _availableCamerasFuture, _availableDevicesFuture, build, _buildAssignDropdown (+37 more)

### Community 7 - "Mobile Analytics Screen"
Cohesion: 0.04
Nodes (59): advice, _AdviceTile, _ai, _aiError, _aiLoading, _aiPayload, _applied, build (+51 more)

### Community 8 - "Apple Platform Runners"
Cohesion: 0.05
Nodes (20): cloud_firestore, Cocoa, file_selector_macos, firebase_auth, firebase_core, firebase_messaging, firebase_storage, Flutter (+12 more)

### Community 9 - "add_device_screen.dart"
Cohesion: 0.09
Nodes (22): AddDeviceScreen, _AddDeviceScreenState, build, _buildFoundCard, _buildManualEntry, _buildNearbyDevices, _buildNearbyTile, _claim (+14 more)

### Community 10 - "ESP32 Firmware (Node + Cam)"
Cohesion: 0.08
Nodes (31): MQTT contract (firmware ↔ bridge), captureAndPublish(), captureFrame(), connectMQTT(), currentBucket(), initCamera(), loop(), publishImage() (+23 more)

### Community 11 - "Mobile Automation Tab"
Cohesion: 0.03
Nodes (58): _aiLoading, _aiPlan, _applyAiPlan, _autoFertilizer, _autoLight, _autoWater, build, _buildActionCard (+50 more)

### Community 12 - "Mobile Plant Detail"
Cohesion: 0.05
Nodes (36): build, _buildConditionCard, _buildField, _buildNotesField, _buildPhotoSection, _buildPreferredConditions, _buildSensorOverview, _confirmDelete (+28 more)

### Community 13 - "Web Client Deps & Tailwind"
Cohesion: 0.07
Nodes (33): autoprefixer, postcss, recharts, tailwindcss, @types/react, @types/react-dom, vite, @vitejs/plugin-react (+25 more)

### Community 14 - "schedules.dart"
Cohesion: 0.10
Nodes (20): b, c, _canonical, _clashes, formatError, _formats, _minutes, next (+12 more)

### Community 15 - "lib.test.js"
Cohesion: 0.31
Nodes (9): FIX_LABELS, fixRows(), fixUpdate(), fixValue(), norm(), settingsChanged(), scheduleList(), applyFix() (+1 more)

### Community 16 - "Linux Flutter Runner"
Cohesion: 0.08
Nodes (14): fl_register_plugins(), main(), first_frame_cb(), my_application_activate(), my_application_class_init(), my_application_dispose(), my_application_init(), my_application_local_command_line() (+6 more)

### Community 17 - "Mobile Zone Fit"
Cohesion: 0.07
Nodes (29): _avgRange, b, byMetric, cur, currentFit, hi, kind, lo (+21 more)

### Community 18 - "plant_diagnosis_model.dart"
Cohesion: 0.12
Nodes (11): AppColors, buildTheme, copyWith, cs, dark, lerp, light, of (+3 more)

### Community 19 - "Mobile Push & Notifications UI"
Cohesion: 0.09
Nodes (13): android, DefaultFirebaseOptions, ios, _deleteToken, _deleting, init, _messaging, _pendingDeleteKey (+5 more)

### Community 20 - "aiAnalytics.js"
Cohesion: 0.14
Nodes (30): AI features (`server/src/routes/ai.js`), avg(), buildPlanMessages(), canonical(), clamp(), cleanSchedule(), COMPANION, DAYS (+22 more)

### Community 21 - "Mobile Zone Model"
Cohesion: 0.06
Nodes (31): alertSummary, allMemberIds, cameraDeviceId, createdAt, deviceId, deviceOnline, fitted, fromDocument (+23 more)

### Community 22 - "Mobile Monitoring Tab"
Cohesion: 0.07
Nodes (28): _avg, build, _buildDeviceStatus, _buildIdealConditions, _buildIdealRows, _buildImagePreview, _buildSensorOverview, _cameraStream (+20 more)

### Community 23 - "Mobile pubspec Dependencies"
Cohesion: 0.07
Nodes (27): dependencies, cloud_firestore, cupertino_icons, firebase_auth, firebase_core, firebase_messaging, firebase_storage, fl_chart (+19 more)

### Community 24 - "Mobile Integration Test"
Cohesion: 0.07
Nodes (22): _admin, adminCount, adminCountWhere, _adminDocs, adminExists, button, deviceId, end (+14 more)

### Community 25 - "zone_summary_card.dart"
Cohesion: 0.09
Nodes (19): Zone, _badge, build, createState, initState, onTap, _plantsStream, _sensorInfo (+11 more)

### Community 26 - "Mobile AI Summary Service"
Cohesion: 0.05
Nodes (42): Advice, aiFallbackMessage, aiResetAt, aiSummaryKinds, AiSummaryResult, AiSummaryService, AiUsage, AutomationPlanResult (+34 more)

### Community 27 - "string"
Cohesion: 0.19
Nodes (4): wWinMain(), CreateAndAttachConsole(), GetCommandLineArguments(), Utf8FromUtf16()

### Community 28 - "Mobile Device Detail"
Cohesion: 0.10
Nodes (20): Device, build, _buildField, _buildInfoRow, _buildSection, _confirmDelete, createState, _deleting (+12 more)

### Community 29 - "Mobile Auth Service"
Cohesion: 0.10
Nodes (15): _auth, currentUser, deleteAccount, _deleteAccountDirectly, _deleteAll, _deleteFile, _firestore, getCurrentUserData (+7 more)

### Community 30 - "win32_window.cpp"
Cohesion: 0.13
Nodes (6): Win32Window::GetClientArea(), Win32Window::Show(), EnableNonClientDpiScaling, WindowClassRegistrar, class_registered_, instance_

### Community 31 - "Mobile Device Service"
Cohesion: 0.09
Nodes (20): assignDeviceToZone, claimDevice, deleteDevice, DeviceClaimException, DeviceService, _firestore, getAvailableCameras, getAvailableDevices (+12 more)

### Community 32 - "Mobile Plant Model"
Cohesion: 0.10
Nodes (20): createdAt, fromDocument, fromMap, id, _n, notes, photoUrl, Plant (+12 more)

### Community 33 - "server/package.json"
Cohesion: 0.09
Nodes (26): cors, node-cron, openai, sharp, dependencies, cors@^2.8.5, express@^4.19.2, firebase@^12.14.0 (+18 more)

### Community 34 - "logic_test.dart"
Cohesion: 0.10
Nodes (7): main, moreTests, now, plant, reading, today, zone

### Community 35 - "devices_screen.dart"
Cohesion: 0.06
Nodes (27): build, build, _buildDeviceCard, _buildSummaryCard, createState, DevicesScreen, _DevicesScreenState, _devicesStream (+19 more)

### Community 36 - "status_label.dart"
Cohesion: 0.20
Nodes (9): app, build, cs, s, scoreColors, status, statusColors, StatusLabel (+1 more)

### Community 37 - "Mobile Edit Profile"
Cohesion: 0.11
Nodes (17): build, _confirmPwCtrl, createState, _currentPwCtrl, dispose, EditProfileScreen, _EditProfileScreenState, _emailDisplay (+9 more)

### Community 38 - "Mobile Plant Health"
Cohesion: 0.07
Nodes (26): createPlantWithId, deletePlant, _firestore, getPlantsByZone, newPlantRef, PlantService, updatePlant, watchPlantsByZone (+18 more)

### Community 39 - "OverviewTab.jsx"
Cohesion: 0.13
Nodes (20): Task 6: Web: admins inside customer zones, and analytics, Clients, GiveDeviceDialog(), give(), zonesWithout(), zoneModules(), addZoneMember(), call() (+12 more)

### Community 40 - "AddPlantModal"
Cohesion: 0.22
Nodes (15): AI_SUMMARY_KINDS, aiFallbackMessage(), fetchAiSummary(), fetchAutomationPlan(), fetchPlantProfile(), identifyPlant(), postJson(), noteAiRemaining() (+7 more)

### Community 41 - "integration.test.js"
Cohesion: 0.13
Nodes (12): DIR, find(), msgs, retained(), runSim(), since(), sleep(), waitFor() (+4 more)

### Community 42 - "Point"
Cohesion: 0.12
Nodes (20): AiQuotaNote(), Switch(), aiLeft(), aiResetTime(), refreshAiUsage(), subscribers, useAiUsage(), AI_FEATURES (+12 more)

### Community 43 - "help_screen.dart"
Cohesion: 0.13
Nodes (14): _busy, createState, dispose, _error, HelpScreen, _kind, _message, _NewRequestSheet (+6 more)

### Community 44 - "Mobile Zone Detail Screen"
Cohesion: 0.12
Nodes (10): build, _confirmDeleteZone, createState, dispose, initState, _tabController, ZoneDetailScreen, _ZoneDetailScreenState (+2 more)

### Community 45 - "Mobile Photo Service"
Cohesion: 0.11
Nodes (15): bucket, d, deleteFile, deletePlantPhotoFile, _firestore, flooredHour, fourHourBucketId, PhotoService (+7 more)

### Community 46 - "notify"
Cohesion: 0.17
Nodes (15): Admin Accounts and Support Requests Implementation Plan, Global Constraints, Server (`web_dashboard/server/`), tell(), bucket, db, pruneStatsDaily(), pruneZoneSnapshots() (+7 more)

### Community 47 - "Docker Compose Setup"
Cohesion: 0.12
Nodes (17): build, depends_on, logging, ports, restart, options, name, max-file (+9 more)

### Community 48 - "device_model.dart"
Cohesion: 0.09
Nodes (20): assignedZoneId, deviceName, deviceType, fertilizerActive, fromDocument, fromMap, hasFertilizerModule, hasIrrigationModule (+12 more)

### Community 49 - "Simulator Package Config"
Cohesion: 0.13
Nodes (16): dependencies, mqtt@^5.15.1, description, devDependencies, aedes@^1.2.0, engines, node, aedes (+8 more)

### Community 50 - "register_screen.dart"
Cohesion: 0.12
Nodes (14): _authService, build, createState, dispose, _emailController, _formKey, _isLoading, _login (+6 more)

### Community 51 - "Mobile Automation Config Model"
Cohesion: 0.12
Nodes (14): aiRecommended, autoFertilizingEnabled, autoLightingEnabled, AutomationConfig, autoWateringEnabled, fertilizingDuration, fertilizingSchedule, fromDocument (+6 more)

### Community 52 - "Mobile Sensor Reading Model"
Cohesion: 0.14
Nodes (11): fromDocument, fromMap, humidity, id, lightLevel, moisture, _n, plantId (+3 more)

### Community 53 - "react"
Cohesion: 0.15
Nodes (22): react, react-router-dom, AuthLayout(), FEATURES, TextField(), AuthContext, analytics, app (+14 more)

### Community 54 - "DashboardPage.jsx"
Cohesion: 0.19
Nodes (21): PageHeader(), NotificationBell(), SEVERITY, TYPE_ICON, Icon(), useNotifications(), notificationPath(), DashboardPage() (+13 more)

### Community 55 - "support_thread_screen.dart"
Cohesion: 0.13
Nodes (13): build, _busy, createState, dispose, _error, _messages, _reply, _request (+5 more)

### Community 56 - "package:firebase_auth/firebase_auth.dart"
Cohesion: 0.12
Nodes (14): _authService, build, _confirmController, createState, dispose, _emailController, _formKey, _isLoading (+6 more)

### Community 57 - "Mobile Notification Model"
Cohesion: 0.14
Nodes (13): AppNotification, createdAt, fromDocument, id, isRead, message, requestId, severity (+5 more)

### Community 58 - "App.jsx"
Cohesion: 0.12
Nodes (37): Task 7: Web: Help page and support threads, react-dom, AdminRoute(), App(), PrivateRoute(), NewRequestDialog(), send(), STATUS_TONE (+29 more)

### Community 59 - "AdminUserPage.jsx"
Cohesion: 0.30
Nodes (10): Task 8: Web: admin console, call(), deleteUser(), listUsers(), setUserAdmin(), setUserDisabled(), AdminLayout(), TABS (+2 more)

### Community 60 - "Desktop CMake Build"
Cohesion: 0.24
Nodes (13): Linux GTK APPLICATION_ID com.example.mobile_app, APPLY_STANDARD_SETTINGS (Linux), Linux relocatable install bundle, flutter INTERFACE library (Linux, libflutter_linux_gtk.so), flutter_assemble target (Linux, tool_backend.sh), Linux runner executable (main.cc, my_application.cc), APPLY_STANDARD_SETTINGS (Windows), Windows in-place install next to executable (+5 more)

### Community 61 - "support_request.dart"
Cohesion: 0.08
Nodes (23): assignedEmail, assignedTo, authorEmail, authorId, createdAt, _date, fromAdmin, fromDocument (+15 more)

### Community 62 - "Win32 Window Content"
Cohesion: 0.23
Nodes (6): FlutterWindow::OnCreate(), Win32Window::OnCreate(), Win32Window, child_content_, quit_on_close_, window_handle_

### Community 63 - "One "hero" soil sensor per zone, unlimited plants"
Cohesion: 0.22
Nodes (8): Anti-goals, Approaches, Design, Goals, Intent, Left to the builder, Non-goals, One "hero" soil sensor per zone, unlimited plants

### Community 64 - "unit.test.js"
Cohesion: 0.18
Nodes (12): identifyPlant(), isPlantPhoto(), parsePlantNetResults(), KINDS, parseMessage(), parseNewRequest(), parseUpdate(), STATUSES (+4 more)

### Community 65 - "FlutterWindow"
Cohesion: 0.25
Nodes (3): FlutterWindow, flutter_controller_, project_

### Community 66 - "Flutter Web Manifest"
Cohesion: 0.18
Nodes (10): background_color, description, display, icons, name, orientation, prefer_related_applications, short_name (+2 more)

### Community 67 - "aiVision.js"
Cohesion: 0.17
Nodes (20): Task 1: Vision module (prompts, validators, image calls), Output contract, Tests, ALIASES, ask(), buildDiagnosisMessages(), buildZoneCheckMessages(), CONDITION_DEFS (+12 more)

### Community 69 - "mqttBridge.js (sole MQTT speaker)"
Cohesion: 0.23
Nodes (13): cameraSnapshots.js (camera image storage), Composite indexes (Firebase console only), FCM push to fcmTokens (mobile only), mqttBridge.js (sole MQTT speaker), Nightly job dailySummary.js (evening summary + pruning), notifications/{id} collection (append-only), notify() notification service, snapshots/{YYYY-MM-DDTHH} camera feed (+5 more)

### Community 70 - "GrowNex"
Cohesion: 0.11
Nodes (19): 1.1 Configure environment, 1.2 Install dependencies, 1.3 Start both processes, 1.4 Production build (optional), 1.5 Run with Docker (optional), 1. Run the website, 2.1 Configure Firebase, 2.2 Install dependencies (+11 more)

### Community 71 - "auth_text_field.dart"
Cohesion: 0.20
Nodes (7): AuthTextField, build, controller, hintText, keyboardType, label, obscureText

### Community 72 - "support_service.dart"
Cohesion: 0.15
Nodes (10): _db, reply, SupportService, watchMessages, watchMine, watchRequest, addMember, _call (+2 more)

### Community 73 - "DeviceDetailPage.jsx"
Cohesion: 0.17
Nodes (19): ModuleList(), Dialog(), Sheet(), useEscape(), useModalFocus(), WIDTH, MODULES, modulesOf() (+11 more)

### Community 74 - "Admin accounts and support requests"
Cohesion: 0.17
Nodes (11): Admin accounts and support requests, Anti-goals, Approaches, Constraints, Goals, How admins act on customer data *(my call)*, How support requests are written *(my call)*, Intent (+3 more)

### Community 75 - "support_widgets.dart"
Cohesion: 0.22
Nodes (6): awaiting, build, fg, label, status, SupportTag

### Community 76 - "dotenv"
Cohesion: 0.13
Nodes (10): dotenv, map, out, [root, devPerClass = '15'], unmapped, labels, dotenv@^16.4.5, db (+2 more)

### Community 77 - "Dart Analyzer Config"
Cohesion: 0.33
Nodes (5): analyzer, exclude, include, linter, rules

### Community 78 - "plant_diagnosis_card.dart"
Cohesion: 0.06
Nodes (29): AddZoneScreen, _AddZoneScreenState, build, _buildPhotoPicker, createState, dispose, _formKey, _loading (+21 more)

### Community 79 - "plant_diagnosis_model.dart"
Cohesion: 0.13
Nodes (14): advice, condition, confidence, createdAt, fromDocument, id, imageUrl, likelyCause (+6 more)

### Community 80 - "diagnosis_service.dart"
Cohesion: 0.12
Nodes (10): _col, delete, _delete, deleteForPlant, DiagnosisService, _firestore, _forPlant, run (+2 more)

### Community 81 - "Sim Camera Morning Frame"
Cohesion: 0.67
Nodes (4): Simulated ESP32-CAM Morning Snapshot, Four Potted Seedlings on Shelf, Morning Time-of-Day Scene, GrowNex Simulated ESP32-CAM

### Community 82 - "Sim Camera Night Frame"
Cohesion: 0.67
Nodes (4): Four Potted Seedlings on Shelf, Grow Light On at Night (pink/purple overhead bar), Night Grow-Light Camera Frame (simulated ESP32-CAM), GrowNex Simulated ESP32-CAM

### Community 83 - "routes/support.js"
Cohesion: 0.16
Nodes (14): express, firebase-admin, [email, flag], app, origins, verifyToken(), router, router (+6 more)

### Community 84 - "README.md"
Cohesion: 0.13
Nodes (21): Device ID scheme (ESP32- / ESP32CAM- + MAC hex), device_simulator/ Node stand-in for both boards, firmware_cam/ ESP32-CAM camera node, firmware/ ESP32 sensor-relay node, HiveMQ MQTT broker (TLS 8883), MQTT topic contract (firmware <-> bridge), reconcileCommands on startup/reconnect, include/secrets.h credentials (gitignored) (+13 more)

### Community 85 - "Sim Camera Midday Frame"
Cohesion: 1.00
Nodes (3): Simulated ESP32-CAM Midday Frame, Four Potted Plants Scene, Simulated ESP32-CAM

### Community 86 - "Sim Camera Evening Frame"
Cohesion: 0.67
Nodes (3): Simulated ESP32-CAM Evening Frame (3-evening.jpg), Four Potted Plants on Windowsill (zone plant slots), GrowNex Simulated ESP32-CAM Feed (caption overlay)

### Community 88 - "HTML Shells"
Cohesion: 0.67
Nodes (3): Flutter web shell (flutter_bootstrap.js, $FLUTTER_BASE_HREF), Roboto from Google Fonts, Web dashboard HTML shell (#root, /src/main.jsx)

### Community 91 - "support.dart"
Cohesion: 0.33
Nodes (4): awaitingReply, statusLabels, supportKinds, supportLimits

### Community 100 - "CLAUDE.md"
Cohesion: 0.20
Nodes (15): Android-only mobile Firebase config, CORS CLIENT_ORIGIN allow-list, Transactional device claiming (unclaimed discovery), Shared Firebase project (Auth + Firestore + Storage), Material Design 3 theming (index.css tokens / theme.dart), mobile_app Flutter app, Firestore/Storage security rules, web_dashboard/client React dashboard (+7 more)

### Community 101 - "healthScoreForPlant"
Cohesion: 0.22
Nodes (9): Global Constraints, One Hero Soil Sensor, Unlimited Plants: Implementation Plan, Review Focus, Task 3: Web client, Task 4: Mobile app, Task 5: Docs and end-to-end check, healthScoreForPlant(), plantStatus() (+1 more)

### Community 102 - "AI features (routes/ai.js)"
Cohesion: 0.20
Nodes (8): AI features (routes/ai.js), aiCache/{today|7days} AI summary cache, aiPlantProfiles/{slug} global cache, Automation schedule string contract (node-cron), automationConfig/{zoneId} collection, OpenRouter via openai SDK (aiClient.js), Threshold watering (30-min per-device cooldown), Sketch: automationConfig/{zoneId}

### Community 103 - "Setup"
Cohesion: 0.20
Nodes (10): 1. Firebase config, 2. Install dependencies, 3. Run, Docker, GrowNex Web Dashboard, Local sandbox, Mobile tests, Project structure (+2 more)

### Community 104 - "schedules.js"
Cohesion: 0.23
Nodes (14): canonical(), clashes(), DAYS, FORMATS, minutes(), ranges(), sortKey(), upsertSchedule() (+6 more)

### Community 105 - "package:cloud_firestore/cloud_firestore.dart"
Cohesion: 0.12
Nodes (12): AutomationConfigService, _firestore, getConfig, saveConfig, saveFields, _firestore, markAllRead, markRead (+4 more)

### Community 106 - "main.dart"
Cohesion: 0.13
Nodes (5): build, initializeApp, main, MyApp, prefs

### Community 107 - "visionEval.js"
Cohesion: 0.22
Nodes (12): calibration(), cohenKappa(), scoreRows(), wilson(), accuracy(), agreement(), fail(), pct() (+4 more)

### Community 108 - "PlantsTab.jsx"
Cohesion: 0.09
Nodes (51): Task 6: Web client, Task 7: Mobile client, DiagnosisList(), PlantDiagnosisCard(), handleDelete(), handleFile(), StatusLabel(), tone() (+43 more)

### Community 109 - "Vision evaluation"
Cohesion: 0.33
Nodes (5): Camera vs sensors (`--task agreement`), Data (gitignored, under `eval/data/`), Protocol (fixed before looking at any result), Run order, Vision evaluation

### Community 110 - "root_screen.dart"
Cohesion: 0.12
Nodes (8): createState, _onTabSelected, RootScreen, _RootScreenState, routeName, _screens, _selectedIndex, _titles

### Community 111 - "AnalyticsPage.jsx"
Cohesion: 0.12
Nodes (36): Web ↔ mobile parity, avg(), avgPref(), buildChartData(), buildOverviewSummary(), DAY_LABELS, describeTrend(), formatMetricStats() (+28 more)

### Community 112 - "State"
Cohesion: 0.17
Nodes (14): AnalyticsScreen, _AnalyticsScreenState, DashboardScreen, _DashboardScreenState, PlantDetailScreen, _PlantDetailScreenState, MonitoringTab, _MonitoringTabState (+6 more)

### Community 113 - "Labelling guide"
Cohesion: 0.40
Nodes (4): Labelling guide, Plant close-ups (`--task plant`), Splits, Zone camera snapshots (`--task zone`)

### Community 114 - "zones/{zoneId} collection"
Cohesion: 0.14
Nodes (17): Account deletion (DELETE /api/auth/me + mobile fallback), devices/{deviceId} collection, Legacy sensorReadings/ and hourly stats/ collections, plants/{plantId} collection, REST API actually used (auth/register, auth/me, ai/*), seed.js demo data (GRX-DEMO-HUB02), Storage photos (zonePhotos/, plantPhotos/), verifyToken middleware (Firebase ID token + userId ownership) (+9 more)

### Community 115 - "Plant health image diagnosis: design"
Cohesion: 0.14
Nodes (13): Anti-goals, Approaches, Calls made by Claude, not the user, Constraints, Data, Docs, Evaluation, Goals (+5 more)

### Community 117 - "ai.js"
Cohesion: 0.17
Nodes (12): loadAutomationContext(), TTL_MS, buildSummaryMessages(), SUMMARY_V, buildPlantProfileMessages(), clamp(), LIGHT, num() (+4 more)

### Community 118 - "lib.test.js"
Cohesion: 0.18
Nodes (14): withZone(), maskReadings(), notMeasuredText(), SENSOR_FIELDS, sensorsOf(), CONDITIONS, compliancePercent(), metricNowScore() (+6 more)

### Community 119 - "plant_diagnosis.dart"
Cohesion: 0.33
Nodes (5): conditionLabel, conditionTone, diagnosisConditions, diagnosisError, _labels

### Community 120 - "status_label.dart"
Cohesion: 0.20
Nodes (7): field, fixLabels, fixUpdate, fixValue, _norm, _same, settingsChanged

### Community 122 - "zoneVisualCheck.js"
Cohesion: 0.28
Nodes (11): Task 5: Zone check on camera snapshots, aiEnabled(), chatJson(), chatJsonRaw(), getClient(), checkZoneImage(), worseZoneStatus(), applyZoneCheck() (+3 more)

### Community 123 - "Review Focus"
Cohesion: 0.25
Nodes (7): Global Constraints, Plant Image Diagnosis Implementation Plan, Review Focus, Task 2: Evaluation metrics, Task 3: Evaluation scripts and protocol files, Task 4: Plant diagnosis endpoint, rules, account cascade, Task 8: Documentation

### Community 124 - "app_bottom_nav.dart"
Cohesion: 0.33
Nodes (4): AppBottomNav, build, currentIndex, onTabSelected

### Community 125 - "useAuth"
Cohesion: 0.22
Nodes (12): AddZoneDialog(), finish(), handleSubmit(), Layout(), nav, Sidebar(), useAuth(), ThemeContext (+4 more)

### Community 128 - "zone_service.dart"
Cohesion: 0.13
Nodes (12): createZoneWithId, deleteZone, _firestore, getStats, getZone, newZoneRef, updateZoneCamera, updateZoneDevice (+4 more)

### Community 129 - "routes/support.js"
Cohesion: 0.19
Nodes (9): openCount(), requests(), reservePost(), STATUS_TITLES, TOO_MANY_OPEN, TOO_MANY_TODAY, AI_LIMITS, aiUsage() (+1 more)

### Community 131 - "Architecture"
Cohesion: 0.40
Nodes (6): Architecture, Environment gotchas, Firestore data model, Firestore is the integration point, flattenDailyStats(), fetchZoneStats()

### Community 132 - "../utils/modules.dart"
Cohesion: 0.33
Nodes (3): build, ModuleSwitches, values

### Community 133 - "FlutterWindow::OnDestroy"
Cohesion: 0.40
Nodes (3): FlutterWindow::OnDestroy(), Win32Window::Destroy(), Win32Window::OnDestroy()

### Community 134 - "package:flutter/material.dart"
Cohesion: 0.06
Nodes (23): _buildEmptyState, _buildSummaryCard, _contentPadding, createState, _filter, initState, _zonesStream, build (+15 more)

### Community 138 - ".Create"
Cohesion: 0.14
Nodes (8): Point, x, y, Scale(), Size, height, width, Win32Window::Win32Window()

### Community 139 - "zoneFit.js"
Cohesion: 0.39
Nodes (7): avgRange(), METRIC_KEYS, overlap(), plantZoneFit(), STARK_METRICS, WEIGHT, zoneFitHint()

### Community 142 - "CLAUDE.md"
Cohesion: 0.50
Nodes (3): Commands, graphify, Overview

## Knowledge Gaps
- **1027 isolated node(s):** `_auth`, `_firestore`, `currentUser`, `login`, `register` (+1022 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1482 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Architecture` connect `Architecture` to `mqttBridge.js`, `ESP32 Firmware (Node + Cam)`, `CLAUDE.md`, `AnalyticsPage.jsx`, `aiAnalytics.js`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **What connects `_auth`, `_firestore`, `currentUser` to the rest of the system?**
  _1027 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `profile_screen.dart` be split into smaller, more focused modules?**
  _Cohesion score 0.044326241134751775 - nodes in this community are weakly interconnected._
- **Why does `Web ↔ mobile parity` connect `AnalyticsPage.jsx` to `DeviceDetailPage.jsx`, `App.jsx`, `Architecture`, `OverviewTab.jsx`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `mqttBridge.js` be split into smaller, more focused modules?**
  _Cohesion score 0.060528559249786874 - nodes in this community are weakly interconnected._
- **Why does `Firestore data model` connect `Architecture` to `notify`, `mqttBridge.js`, `lib.test.js`, `AnalyticsPage.jsx`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `isAdmin` be split into smaller, more focused modules?**
  _Cohesion score 0.12535612535612536 - nodes in this community are weakly interconnected._