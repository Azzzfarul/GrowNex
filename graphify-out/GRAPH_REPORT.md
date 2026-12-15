# Graph Report - GrowNex  (2026-12-15)

## Corpus Check
- 233 files · ~154,802 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 74 file(s) not represented in the graph (top: (none) 20, .xcconfig 8, .xml 7)
- WARNING: 74 of 319 files seen (23%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 2673 nodes · 5106 edges · 136 communities (121 shown, 15 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 188 edges (avg confidence: 0.92)
- Token cost: 469,489 input · 0 output

## Graph Freshness
- Built from commit: `093ddca5`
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
- WindowClassRegistrar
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
- Icon
- Point
- help_screen.dart
- Mobile Zone Detail Screen
- Mobile Photo Service
- Mobile Add Zone Screen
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
- useAuth
- react
- Desktop CMake Build
- support_request.dart
- Win32 Window Content
- One "hero" soil sensor per zone, unlimited plants
- routes/support.js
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
- firebase_options.dart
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
- analytics.js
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
- plant_screen.dart
- Labelling guide
- zones/{zoneId} collection
- Plant health image diagnosis: design
- _ScheduleListState
- ai.js
- plantHealth.js
- plant_diagnosis.dart
- status_label.dart
- zoneVisualCheck.js
- Review Focus
- app_bottom_nav.dart
- Review Focus
- .MessageHandler
- .MessageHandler
- aiClient.js
- scripts
- ai_quota_note.dart
- package:flutter/material.dart
- NewRequestDialog
- .Create
- zoneFit.js
- CLAUDE.md

## God Nodes (most connected - your core abstractions)
1. `Icon()` - 97 edges
2. `AnalyticsPage()` - 51 edges
3. `useAuth()` - 50 edges
4. `TextField()` - 42 edges
5. `react` - 38 edges
6. `Loading()` - 34 edges
7. `Dialog()` - 32 edges
8. `react-router-dom` - 29 edges
9. `Win32Window` - 27 edges
10. `App()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Left to the builder` --references--> `listUsers()`  [INFERRED]
  docs/superpowers/specs/2026-12-14-admin-and-support-design.md → web_dashboard/client/src/lib/adminApi.js
- `Global Constraints` --references--> `downscaleToJpeg()`  [INFERRED]
  docs/superpowers/plans/2026-11-16-plant-image-diagnosis.md → web_dashboard/client/src/lib/photoUpload.js
- `Evaluation` --references--> `downscaleToJpeg()`  [INFERRED]
  docs/superpowers/specs/2026-11-16-plant-image-diagnosis-design.md → web_dashboard/client/src/lib/photoUpload.js
- `Constraints` --references--> `validatePlan()`  [INFERRED]
  docs/superpowers/specs/2026-11-16-plant-image-diagnosis-design.md → web_dashboard/server/src/services/aiAnalytics.js
- `How support requests are written *(my call)*` --references--> `notify()`  [INFERRED]
  docs/superpowers/specs/2026-12-14-admin-and-support-design.md → web_dashboard/server/src/services/notifications.js

## Import Cycles
- None detected.

## Communities (136 total, 15 thin omitted)

### Community 0 - "profile_screen.dart"
Cohesion: 0.07
Nodes (28): AnalyticsScreen, _AnalyticsScreenState, DashboardScreen, _DashboardScreenState, _CameraCard, _CameraCardState, _MembersCard, _MembersCardState (+20 more)

### Community 1 - "mqttBridge.js"
Cohesion: 0.06
Nodes (65): Actuators and automation (`mqttBridge.js`), Non-goals, bucket, db, fourHourBucketId(), saveZoneSnapshot(), ACTUATOR_LABEL, actuatorCache (+57 more)

### Community 2 - "isAdmin"
Cohesion: 0.09
Nodes (37): Admin Accounts and Support Requests Implementation Plan, Global Constraints, Review Focus, Task 10: Docs, graph and full verification, Task 1: Admin role foundation (server), Task 2: Security rules for admins and support requests, Task 3: Admins in the AI and member routes, Task 4: Support requests (server) (+29 more)

### Community 3 - "Mobile Analytics Utils"
Cohesion: 0.03
Nodes (67): above, avgPref, b, below, buckets, buildOverviewSummary, checked, compliancePercent (+59 more)

### Community 4 - "simulator.js"
Cohesion: 0.06
Nodes (37): applyRelays(), broker, brokerConfig(), clamp(), clients(), connect(), currentBucket(), fail() (+29 more)

### Community 5 - "Mobile Add Plant Screen"
Cohesion: 0.04
Nodes (49): AddPlantScreen, _AddPlantScreenState, _aiApplied, _aiCareNotes, _aiCommonName, _aiConfidence, _aiLoading, _aiReason (+41 more)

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
Cohesion: 0.07
Nodes (26): Device, AddDeviceScreen, _AddDeviceScreenState, build, _buildFoundCard, _buildManualEntry, _buildNearbyDevices, _buildNearbyTile (+18 more)

### Community 10 - "ESP32 Firmware (Node + Cam)"
Cohesion: 0.08
Nodes (31): MQTT contract (firmware ↔ bridge), captureAndPublish(), captureFrame(), connectMQTT(), currentBucket(), initCamera(), loop(), publishImage() (+23 more)

### Community 11 - "Mobile Automation Tab"
Cohesion: 0.03
Nodes (60): _aiLoading, _aiPlan, _applyAiPlan, _autoFertilizer, _autoLight, AutomationTab, _AutomationTabState, _autoWater (+52 more)

### Community 12 - "Mobile Plant Detail"
Cohesion: 0.05
Nodes (38): build, _buildConditionCard, _buildField, _buildNotesField, _buildPhotoSection, _buildPreferredConditions, _buildSensorOverview, _confirmDelete (+30 more)

### Community 13 - "Web Client Deps & Tailwind"
Cohesion: 0.07
Nodes (33): autoprefixer, postcss, recharts, tailwindcss, @types/react, @types/react-dom, vite, @vitejs/plugin-react (+25 more)

### Community 14 - "schedules.dart"
Cohesion: 0.10
Nodes (20): b, c, _canonical, _clashes, formatError, _formats, _minutes, next (+12 more)

### Community 15 - "lib.test.js"
Cohesion: 0.17
Nodes (15): withZone(), FIX_LABELS, fixRows(), fixUpdate(), fixValue(), norm(), settingsChanged(), CONDITIONS (+7 more)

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
Cohesion: 0.13
Nodes (10): _deleteToken, _deleting, init, _messaging, _pendingDeleteKey, PushService, _register, _save (+2 more)

### Community 20 - "aiAnalytics.js"
Cohesion: 0.14
Nodes (29): AI features (`server/src/routes/ai.js`), avg(), canonical(), clamp(), cleanSchedule(), COMPANION, DAYS, dominantLightCondition() (+21 more)

### Community 21 - "Mobile Zone Model"
Cohesion: 0.06
Nodes (31): alertSummary, allMemberIds, cameraDeviceId, createdAt, deviceId, deviceOnline, fitted, fromDocument (+23 more)

### Community 22 - "Mobile Monitoring Tab"
Cohesion: 0.06
Nodes (30): _avg, build, _buildDeviceStatus, _buildIdealConditions, _buildIdealRows, _buildImagePreview, _buildSensorOverview, _cameraStream (+22 more)

### Community 23 - "Mobile pubspec Dependencies"
Cohesion: 0.07
Nodes (27): dependencies, cloud_firestore, cupertino_icons, firebase_auth, firebase_core, firebase_messaging, firebase_storage, fl_chart (+19 more)

### Community 24 - "Mobile Integration Test"
Cohesion: 0.07
Nodes (22): _admin, adminCount, adminCountWhere, _adminDocs, adminExists, button, deviceId, end (+14 more)

### Community 25 - "zone_summary_card.dart"
Cohesion: 0.05
Nodes (36): Zone, _badge, build, createState, initState, onTap, _plantsStream, _sensorInfo (+28 more)

### Community 26 - "Mobile AI Summary Service"
Cohesion: 0.05
Nodes (42): Advice, aiFallbackMessage, aiResetAt, aiSummaryKinds, AiSummaryResult, AiSummaryService, AiUsage, AutomationPlanResult (+34 more)

### Community 27 - "string"
Cohesion: 0.12
Nodes (4): wWinMain(), CreateAndAttachConsole(), GetCommandLineArguments(), Utf8FromUtf16()

### Community 28 - "Mobile Device Detail"
Cohesion: 0.10
Nodes (19): build, _buildField, _buildInfoRow, _buildSection, _confirmDelete, createState, _deleting, device (+11 more)

### Community 29 - "Mobile Auth Service"
Cohesion: 0.10
Nodes (15): _auth, currentUser, deleteAccount, _deleteAccountDirectly, _deleteAll, _deleteFile, _firestore, getCurrentUserData (+7 more)

### Community 30 - "WindowClassRegistrar"
Cohesion: 0.25
Nodes (3): WindowClassRegistrar, class_registered_, instance_

### Community 31 - "Mobile Device Service"
Cohesion: 0.09
Nodes (20): assignDeviceToZone, claimDevice, deleteDevice, DeviceClaimException, DeviceService, _firestore, getAvailableCameras, getAvailableDevices (+12 more)

### Community 32 - "Mobile Plant Model"
Cohesion: 0.10
Nodes (20): createdAt, fromDocument, fromMap, id, _n, notes, photoUrl, Plant (+12 more)

### Community 33 - "server/package.json"
Cohesion: 0.11
Nodes (22): cors, node-cron, openai, sharp, dependencies, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2 (+14 more)

### Community 34 - "logic_test.dart"
Cohesion: 0.10
Nodes (7): main, moreTests, now, plant, reading, today, zone

### Community 35 - "devices_screen.dart"
Cohesion: 0.09
Nodes (18): build, build, _buildDeviceCard, _buildSummaryCard, createState, DevicesScreen, _DevicesScreenState, _devicesStream (+10 more)

### Community 36 - "status_label.dart"
Cohesion: 0.20
Nodes (9): app, build, cs, s, scoreColors, status, statusColors, StatusLabel (+1 more)

### Community 37 - "Mobile Edit Profile"
Cohesion: 0.11
Nodes (17): build, _confirmPwCtrl, createState, _currentPwCtrl, dispose, EditProfileScreen, _EditProfileScreenState, _emailDisplay (+9 more)

### Community 38 - "Mobile Plant Health"
Cohesion: 0.06
Nodes (32): active, allSensors, fitted, FittedModule, fittedModules, icon, maskReadings, modulesOf (+24 more)

### Community 39 - "OverviewTab.jsx"
Cohesion: 0.16
Nodes (18): Task 6: Web: admins inside customer zones, and analytics, AddZoneDialog(), finish(), handleSubmit(), canManageZone(), uploadZonePhoto(), addZoneMember(), call() (+10 more)

### Community 40 - "AddPlantModal"
Cohesion: 0.18
Nodes (18): AI_SUMMARY_KINDS, aiFallbackMessage(), fetchAiSummary(), fetchAutomationPlan(), fetchPlantProfile(), identifyPlant(), postJson(), noteAiRemaining() (+10 more)

### Community 41 - "Icon"
Cohesion: 0.22
Nodes (16): AuthLayout(), FEATURES, Icon(), TextField(), ForgotPasswordModal(), LoginPage(), handleSubmit(), validate() (+8 more)

### Community 42 - "Point"
Cohesion: 0.13
Nodes (18): AiQuotaNote(), Switch(), aiLeft(), aiResetTime(), refreshAiUsage(), subscribers, useAiUsage(), AI_FEATURES (+10 more)

### Community 43 - "help_screen.dart"
Cohesion: 0.13
Nodes (14): _busy, createState, dispose, _error, HelpScreen, _kind, _message, _NewRequestSheet (+6 more)

### Community 44 - "Mobile Zone Detail Screen"
Cohesion: 0.12
Nodes (10): build, _confirmDeleteZone, createState, dispose, initState, _tabController, ZoneDetailScreen, _ZoneDetailScreenState (+2 more)

### Community 45 - "Mobile Photo Service"
Cohesion: 0.11
Nodes (15): bucket, d, deleteFile, deletePlantPhotoFile, _firestore, flooredHour, fourHourBucketId, PhotoService (+7 more)

### Community 46 - "Mobile Add Zone Screen"
Cohesion: 0.12
Nodes (13): AddZoneScreen, _AddZoneScreenState, build, _buildPhotoPicker, createState, dispose, _formKey, _loading (+5 more)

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
Cohesion: 0.15
Nodes (11): fromDocument, fromMap, humidity, id, lightLevel, moisture, _n, plantId (+3 more)

### Community 53 - "react"
Cohesion: 0.24
Nodes (12): react, react-router-dom, AuthContext, analytics, app, auth, db, firebaseConfig (+4 more)

### Community 54 - "DashboardPage.jsx"
Cohesion: 0.20
Nodes (16): NotificationBell(), SEVERITY, TYPE_ICON, formatRelative(), useNotifications(), notificationPath(), DashboardPage(), defaultAlertMessage() (+8 more)

### Community 55 - "support_thread_screen.dart"
Cohesion: 0.13
Nodes (13): build, _busy, createState, dispose, _error, _messages, _reply, _request (+5 more)

### Community 56 - "package:firebase_auth/firebase_auth.dart"
Cohesion: 0.12
Nodes (14): _authService, build, _confirmController, createState, dispose, _emailController, _formKey, _isLoading (+6 more)

### Community 57 - "Mobile Notification Model"
Cohesion: 0.13
Nodes (13): AppNotification, createdAt, fromDocument, id, isRead, message, requestId, severity (+5 more)

### Community 58 - "useAuth"
Cohesion: 0.14
Nodes (28): Task 7: Web: Help page and support threads, react-dom, AdminRoute(), App(), PrivateRoute(), Layout(), PageHeader(), nav (+20 more)

### Community 59 - "react"
Cohesion: 0.16
Nodes (21): Task 8: Web: admin console, STATUS_TONE, StatusTag(), SupportRequestRow(), overviewCounts(), call(), deleteUser(), listUsers() (+13 more)

### Community 60 - "Desktop CMake Build"
Cohesion: 0.24
Nodes (13): Linux GTK APPLICATION_ID com.example.mobile_app, APPLY_STANDARD_SETTINGS (Linux), Linux relocatable install bundle, flutter INTERFACE library (Linux, libflutter_linux_gtk.so), flutter_assemble target (Linux, tool_backend.sh), Linux runner executable (main.cc, my_application.cc), APPLY_STANDARD_SETTINGS (Windows), Windows in-place install next to executable (+5 more)

### Community 61 - "support_request.dart"
Cohesion: 0.08
Nodes (23): assignedEmail, assignedTo, authorEmail, authorId, createdAt, _date, fromAdmin, fromDocument (+15 more)

### Community 62 - "Win32 Window Content"
Cohesion: 0.14
Nodes (10): FlutterWindow::OnCreate(), FlutterWindow::OnDestroy(), Win32Window::Destroy(), Win32Window::GetClientArea(), Win32Window::OnCreate(), Win32Window::OnDestroy(), Win32Window, child_content_ (+2 more)

### Community 63 - "One "hero" soil sensor per zone, unlimited plants"
Cohesion: 0.22
Nodes (8): Anti-goals, Approaches, Design, Goals, Intent, Left to the builder, Non-goals, One "hero" soil sensor per zone, unlimited plants

### Community 64 - "routes/support.js"
Cohesion: 0.22
Nodes (11): otherAdmins(), STATUS_TITLES, tell(), adminUids(), KINDS, parseMessage(), parseNewRequest(), parseUpdate() (+3 more)

### Community 65 - "FlutterWindow"
Cohesion: 0.25
Nodes (3): FlutterWindow, flutter_controller_, project_

### Community 66 - "Flutter Web Manifest"
Cohesion: 0.18
Nodes (10): background_color, description, display, icons, name, orientation, prefer_related_applications, short_name (+2 more)

### Community 67 - "aiVision.js"
Cohesion: 0.18
Nodes (18): Task 1: Vision module (prompts, validators, image calls), Output contract, Tests, ALIASES, buildDiagnosisMessages(), buildZoneCheckMessages(), CONDITION_DEFS, confidence() (+10 more)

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
Nodes (19): GiveDeviceDialog(), give(), ModuleList(), zonesWithout(), MODULES, modulesOf(), offForRemoved(), zoneModules() (+11 more)

### Community 74 - "Admin accounts and support requests"
Cohesion: 0.17
Nodes (11): Admin accounts and support requests, Anti-goals, Approaches, Constraints, Goals, How admins act on customer data *(my call)*, How support requests are written *(my call)*, Intent (+3 more)

### Community 75 - "support_widgets.dart"
Cohesion: 0.22
Nodes (6): awaiting, build, fg, label, status, SupportTag

### Community 76 - "firebase_options.dart"
Cohesion: 0.29
Nodes (3): android, DefaultFirebaseOptions, ios

### Community 77 - "Dart Analyzer Config"
Cohesion: 0.33
Nodes (5): analyzer, exclude, include, linter, rules

### Community 78 - "plant_diagnosis_card.dart"
Cohesion: 0.11
Nodes (16): build, _buildResult, _busy, createState, _delete, _error, initState, _openId (+8 more)

### Community 79 - "plant_diagnosis_model.dart"
Cohesion: 0.13
Nodes (14): advice, condition, confidence, createdAt, fromDocument, id, imageUrl, likelyCause (+6 more)

### Community 80 - "diagnosis_service.dart"
Cohesion: 0.13
Nodes (10): _col, delete, _delete, deleteForPlant, DiagnosisService, _firestore, _forPlant, run (+2 more)

### Community 81 - "Sim Camera Morning Frame"
Cohesion: 0.67
Nodes (4): Simulated ESP32-CAM Morning Snapshot, Four Potted Seedlings on Shelf, Morning Time-of-Day Scene, GrowNex Simulated ESP32-CAM

### Community 82 - "Sim Camera Night Frame"
Cohesion: 0.67
Nodes (4): Four Potted Seedlings on Shelf, Grow Light On at Night (pink/purple overhead bar), Night Grow-Light Camera Frame (simulated ESP32-CAM), GrowNex Simulated ESP32-CAM

### Community 83 - "routes/support.js"
Cohesion: 0.08
Nodes (23): dotenv, express, firebase-admin, map, out, [root, devPerClass = '15'], unmapped, labels (+15 more)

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

### Community 101 - "analytics.js"
Cohesion: 0.13
Nodes (24): Architecture, Environment gotchas, Firestore is the integration point, Web ↔ mobile parity, Task 3: Web client, Task 4: Mobile app, avgPref(), buildChartData() (+16 more)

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
Cohesion: 0.20
Nodes (12): calibration(), cohenKappa(), scoreRows(), wilson(), accuracy(), agreement(), fail(), pct() (+4 more)

### Community 108 - "PlantsTab.jsx"
Cohesion: 0.08
Nodes (54): Task 6: Web client, Task 7: Mobile client, Clients, DiagnosisList(), PlantDiagnosisCard(), handleDelete(), handleFile(), Dialog() (+46 more)

### Community 109 - "Vision evaluation"
Cohesion: 0.33
Nodes (5): Camera vs sensors (`--task agreement`), Data (gitignored, under `eval/data/`), Protocol (fixed before looking at any result), Run order, Vision evaluation

### Community 110 - "root_screen.dart"
Cohesion: 0.12
Nodes (8): createState, _onTabSelected, RootScreen, _RootScreenState, routeName, _screens, _selectedIndex, _titles

### Community 111 - "AnalyticsPage.jsx"
Cohesion: 0.16
Nodes (22): avg(), generateInsights(), metricStats(), maskReadings(), notMeasuredText(), SENSOR_FIELDS, sensorsOf(), compliancePercent() (+14 more)

### Community 112 - "plant_screen.dart"
Cohesion: 0.17
Nodes (8): _buildFilterButton, createState, initState, PlantScreen, _PlantScreenState, routeName, _selectedFilter, _zonesStream

### Community 113 - "Labelling guide"
Cohesion: 0.40
Nodes (4): Labelling guide, Plant close-ups (`--task plant`), Splits, Zone camera snapshots (`--task zone`)

### Community 114 - "zones/{zoneId} collection"
Cohesion: 0.14
Nodes (17): Account deletion (DELETE /api/auth/me + mobile fallback), devices/{deviceId} collection, Legacy sensorReadings/ and hourly stats/ collections, plants/{plantId} collection, REST API actually used (auth/register, auth/me, ai/*), seed.js demo data (GRX-DEMO-HUB02), Storage photos (zonePhotos/, plantPhotos/), verifyToken middleware (Firebase ID token + userId ownership) (+9 more)

### Community 115 - "Plant health image diagnosis: design"
Cohesion: 0.15
Nodes (12): Anti-goals, Approaches, Calls made by Claude, not the user, Constraints, Data, Docs, Evaluation, Goals (+4 more)

### Community 117 - "ai.js"
Cohesion: 0.12
Nodes (18): loadAutomationContext(), TTL_MS, buildPlanMessages(), buildSummaryMessages(), SUMMARY_V, buildPlantProfileMessages(), clamp(), LIGHT (+10 more)

### Community 118 - "plantHealth.js"
Cohesion: 0.26
Nodes (10): Firestore data model, flattenDailyStats(), scoreBadge(), metricNowScore(), plantHealth(), plantHealthSummary(), plantHealthText(), fetchZoneStats() (+2 more)

### Community 119 - "plant_diagnosis.dart"
Cohesion: 0.33
Nodes (5): conditionLabel, conditionTone, diagnosisConditions, diagnosisError, _labels

### Community 120 - "status_label.dart"
Cohesion: 0.20
Nodes (7): field, fixLabels, fixUpdate, fixValue, _norm, _same, settingsChanged

### Community 122 - "zoneVisualCheck.js"
Cohesion: 0.42
Nodes (8): Task 5: Zone check on camera snapshots, aiEnabled(), checkZoneImage(), worseZoneStatus(), applyZoneCheck(), checkZoneSnapshot(), db, MIN_CONFIDENCE

### Community 123 - "Review Focus"
Cohesion: 0.25
Nodes (7): Global Constraints, Plant Image Diagnosis Implementation Plan, Review Focus, Task 2: Evaluation metrics, Task 3: Evaluation scripts and protocol files, Task 4: Plant diagnosis endpoint, rules, account cascade, Task 8: Documentation

### Community 124 - "app_bottom_nav.dart"
Cohesion: 0.33
Nodes (4): AppBottomNav, build, currentIndex, onTabSelected

### Community 125 - "Review Focus"
Cohesion: 0.33
Nodes (5): Global Constraints, One Hero Soil Sensor, Unlimited Plants: Implementation Plan, Review Focus, Task 2: Server (bridge, AI prompt, seed, sandbox), Task 5: Docs and end-to-end check

### Community 127 - ".MessageHandler"
Cohesion: 0.19
Nodes (5): Win32Window::GetHandle(), Win32Window::Show(), EnableFullDpiSupportIfAvailable(), EnableNonClientDpiScaling, Win32Window::Win32Window()

### Community 128 - "aiClient.js"
Cohesion: 0.43
Nodes (6): Server, chatJson(), chatJsonRaw(), getClient(), ask(), diagnosePlantImage()

### Community 129 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, dev, start, test, test:integration

### Community 132 - "ai_quota_note.dart"
Cohesion: 0.25
Nodes (7): AiQuotaNote, _AiQuotaNoteState, build, createState, initState, kind, prefix

### Community 134 - "package:flutter/material.dart"
Cohesion: 0.06
Nodes (27): _buildEmptyState, _buildSummaryCard, _contentPadding, createState, _filter, initState, _zonesStream, build (+19 more)

### Community 135 - "NewRequestDialog"
Cohesion: 0.48
Nodes (6): NewRequestDialog(), send(), call(), createSupportRequest(), postSupportMessage(), updateSupportRequest()

### Community 138 - ".Create"
Cohesion: 0.18
Nodes (7): Point, x, y, Scale(), Size, height, width

### Community 139 - "zoneFit.js"
Cohesion: 0.39
Nodes (7): avgRange(), METRIC_KEYS, overlap(), plantZoneFit(), STARK_METRICS, WEIGHT, zoneFitHint()

### Community 142 - "CLAUDE.md"
Cohesion: 0.50
Nodes (3): Commands, graphify, Overview

## Knowledge Gaps
- **1027 isolated node(s):** `name`, `ranKey`, `maxOnMs`, `cmd`, `onSince` (+1022 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1479 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Architecture` connect `analytics.js` to `mqttBridge.js`, `ESP32 Firmware (Node + Cam)`, `CLAUDE.md`, `aiAnalytics.js`, `plantHealth.js`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **What connects `name`, `ranKey`, `maxOnMs` to the rest of the system?**
  _1027 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `profile_screen.dart` be split into smaller, more focused modules?**
  _Cohesion score 0.07226890756302522 - nodes in this community are weakly interconnected._
- **Why does `Win32Window` connect `Win32 Window Content` to `FlutterWindow`, `.Create`, `string`, `.MessageHandler`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `mqttBridge.js` be split into smaller, more focused modules?**
  _Cohesion score 0.061457418788410885 - nodes in this community are weakly interconnected._
- **Why does `FlutterWindow` connect `FlutterWindow` to `.MessageHandler`, `string`, `Win32 Window Content`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `isAdmin` be split into smaller, more focused modules?**
  _Cohesion score 0.08859357696567 - nodes in this community are weakly interconnected._