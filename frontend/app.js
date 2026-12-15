/**
 * Swasth-Vani Application Logic (app.js v2)
 * Offline-First PWA controller: Bilingual EN/HI UI, Dual Web Speech Voice Input,
 * Multi-Test Rule-Based Triage, IndexedDB Queuing, Idempotent FastAPI Sync,
 * Dual Inline SVG Charts, and PHC Doctor Review Drawer.
 */

(function () {
  'use strict';

  const PRIMARY_API_HOST = window.location.hostname || '127.0.0.1';
  const API_PROTOCOL = window.location.protocol === 'https:' ? 'https:' : 'http:';
  const IS_LOCAL_HOST =
    PRIMARY_API_HOST === '127.0.0.1' ||
    PRIMARY_API_HOST === 'localhost' ||
    PRIMARY_API_HOST === '::1';

  function safeStorageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_) {}
  }

  function normalizeApiBase(raw) {
    return String(raw || '').trim().replace(/\/+$/, '');
  }

  function detectInitialApiBase() {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = normalizeApiBase(params.get('api'));
      if (fromQuery) {
        safeStorageSet('swasth_api_base', fromQuery);
        return fromQuery;
      }
    } catch (_) {}

    const fromStorage = normalizeApiBase(safeStorageGet('swasth_api_base'));
    if (fromStorage) return fromStorage;

    if (!window.location.protocol.startsWith('http')) {
      return 'http://127.0.0.1:8000';
    }

    if (IS_LOCAL_HOST && window.location.port !== '8000') {
      return `${API_PROTOCOL}//${PRIMARY_API_HOST}:8000`;
    }

    if (PRIMARY_API_HOST.endsWith('.github.io')) {
      return 'https://swasth-vani-ete0.onrender.com';
    }

    // Single-origin FastAPI / Cloud deployment (same host serves frontend + /api/*)
    return '';
  }

  let resolvedApiBase = detectInitialApiBase();

  const DONUT_RADIUS = 68;
  const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

  const SYMPTOM_META = [
    { key: 'Fever', en: 'Fever', hi: 'बुखार', highRisk: false },
    { key: 'Persistent Cough', en: 'Persistent Cough', hi: 'लगातार खांसी', highRisk: false },
    { key: 'Breathlessness', en: 'Breathlessness', hi: 'सांस फूलना', highRisk: true },
    { key: 'Chest Pain', en: 'Chest Pain', hi: 'सीने में दर्द', highRisk: true },
    { key: 'Severe Fatigue', en: 'Severe Fatigue', hi: 'अत्यधिक थकान', highRisk: false },
    { key: 'Dizziness', en: 'Dizziness', hi: 'चक्कर आना', highRisk: false },
    { key: 'Persistent Vomiting', en: 'Persistent Vomiting', hi: 'लगातार उल्टी', highRisk: true },
    { key: 'Blurred Vision / Severe Headache', en: 'Blurred Vision / Headache', hi: 'धुंधली दृष्टि / तेज सिरदर्द', highRisk: false },
    { key: 'Pedal Edema (Swelling)', en: 'Pedal Edema (Swelling)', hi: 'पैरों/चेहरे में सूजन', highRisk: false }
  ];

  const QUICK_PRESETS = {
    normal: {
      patient_name: 'Sita Verma',
      age: 29,
      gender: 'Female',
      village: 'Pipra Kalan',
      temperature: 98.4,
      spo2: 99,
      bp: '116/74',
      pulse_rate: 74,
      resp_rate: 16,
      blood_glucose: 104,
      glucose_type: 'Random (RBS)',
      hemoglobin: 12.6,
      pallor: false,
      malaria_rdt: 'Negative',
      dengue_rdt: 'Negative',
      is_pregnant: false,
      symptoms: []
    },
    malaria: {
      patient_name: 'Mohan Lal',
      age: 56,
      gender: 'Male',
      village: 'Rampur',
      temperature: 102.6,
      spo2: 89,
      bp: '146/92',
      pulse_rate: 118,
      resp_rate: 29,
      blood_glucose: 128,
      glucose_type: 'Random (RBS)',
      hemoglobin: 11.4,
      pallor: false,
      malaria_rdt: 'Positive',
      dengue_rdt: 'Negative',
      is_pregnant: false,
      symptoms: ['Fever', 'Breathlessness']
    },
    anemia: {
      patient_name: 'Anita Devi',
      age: 25,
      gender: 'Female',
      village: 'Sundarpur',
      temperature: 98.9,
      spo2: 97,
      bp: '144/94',
      pulse_rate: 104,
      resp_rate: 20,
      blood_glucose: 96,
      glucose_type: 'Random (RBS)',
      hemoglobin: 6.4,
      pallor: true,
      malaria_rdt: 'Negative',
      dengue_rdt: 'Not Done',
      is_pregnant: true,
      symptoms: ['Severe Fatigue', 'Pedal Edema (Swelling)']
    },
    diabetes: {
      patient_name: 'Hariram Patel',
      age: 62,
      gender: 'Male',
      village: 'Nayagaon - Ward 4',
      temperature: 99.1,
      spo2: 96,
      bp: '184/112',
      pulse_rate: 108,
      resp_rate: 20,
      blood_glucose: 342,
      glucose_type: 'Random (RBS)',
      hemoglobin: 13.1,
      pallor: false,
      malaria_rdt: 'Not Done',
      dengue_rdt: 'Not Done',
      is_pregnant: false,
      symptoms: ['Dizziness']
    }
  };

  const I18N = {
    en: {
      brandSubtitle: 'Offline-First Rural Healthcare Screening Assistant',
      onlineStatus: 'Online • Auto-Sync Active',
      offlineStatus: 'Offline Mode • Local Queue',
      serverOfflineStatus: 'PHC Server Offline • Auto-Retry',
      pendingWord: 'Pending',
      syncNow: 'Sync Now',
      syncing: 'Syncing...',
      simOffline: 'Simulate Offline',
      tabScreening: 'Field Worker Screening',
      tabDashboard: 'PHC Doctor Triage Dashboard',
      formTitle: 'Patient Screening Intake',
      formSubtitle: 'Multi-parameter rural screening for ASHA & ANM health workers',
      clearBtn: 'Clear',
      presetStripTitle: 'Quick Test Case:',
      presetNormal: 'Normal Checkup',
      presetMalaria: 'Malaria + Hypoxia',
      presetAnemia: 'ANC Severe Anemia',
      presetDiabetes: 'High Glucose / BP',
      patientDetailsHeading: '1. Patient Details',
      requiredHint: '* Required fields',
      labelPatientName: 'Patient Name *',
      placeholderName: 'e.g., Ramesh Kumar',
      voiceReadyHint: 'Tap mic on Name or Village to dictate (online voice support)',
      voiceOfflineHint: 'Voice input unavailable offline — type details manually',
      voiceUnsupportedHint: 'Voice input not supported in this browser — type manually',
      voiceListeningHint: 'Listening... Speak clearly into your microphone',
      labelAge: 'Age (Years) *',
      placeholderAge: 'e.g., 45',
      labelGender: 'Gender *',
      genderMale: 'Male',
      genderFemale: 'Female',
      genderOther: 'Other',
      labelVillage: 'Village / Ward *',
      placeholderVillage: 'e.g., Rampur, Ward 4',
      vitalsHeading: '2. Core Clinical Vitals',
      vitalsRefHint: '98.6°F • SpO2 ≥95% • 120/80 • 76 bpm',
      labelTemp: 'Temp (°F) *',
      labelSpo2: 'SpO2 (%) *',
      labelBp: 'BP (mmHg) *',
      labelPulse: 'Pulse (bpm)',
      tempRangeHint: 'High ≥ 101°F',
      spo2RangeHint: 'High < 94%',
      bpRangeHint: '≥140/90 Mod • ≥180/120 High',
      pulseRangeHint: 'High ≥120 or ≤45',
      rapidTestsHeading: '3. Targeted Rural Screening Tests',
      rapidTestsHint: 'Optional — fill any test performed in field',
      testGlucoseTitle: 'Blood Glucose (Sugar)',
      glucoseRangeHint: 'High <60 or ≥300 • Mod ≥200 RBS',
      testAnemiaTitle: 'Anemia / Hemoglobin',
      labelPallor: 'Pallor Signs',
      hbRangeHint: 'Severe <7.0 g/dL • Mod <11.0',
      testVectorTitle: 'Malaria & Dengue RDT',
      rdtKitTag: 'Rapid Kit',
      labelMalariaRdt: 'Malaria',
      labelDengueRdt: 'Dengue',
      testRespAncTitle: 'Respiratory & ANC',
      labelPregnant: 'Pregnant (ANC)',
      respRangeHint: 'High ≥28/min • ANC BP ≥140/90',
      symptomsHeading: '4. Observed Symptoms & Danger Signs',
      symptomsHint: 'Tap all that apply',
      submitBtn: 'Save Screening Record',
      triagePreviewTitle: 'Live Rule-Based Triage Preview',
      ruleEngineTag: 'Rule-Based',
      triageAwaiting: 'Enter vitals or tap screening tests to evaluate priority.',
      triageHighLabel: 'HIGH PRIORITY',
      triageModerateLabel: 'MODERATE',
      triageNormalLabel: 'NORMAL',
      ruleHighHtml: '<strong>High Priority:</strong> Temp ≥101°F, SpO2 &lt;94%, BP ≥180/120 or &lt;90 sys, Hb &lt;7.0, Glucose &lt;60/≥300, Malaria/Dengue RDT+, Resp ≥28, ANC danger signs',
      ruleModerateHtml: '<strong>Moderate:</strong> Temp 99.5–100.9°F, BP ≥140/90, Hb 7–10.9, RBS ≥200/FBS ≥126, Cough + Fatigue',
      ruleNormalHtml: '<strong>Normal:</strong> All screened vitals &amp; rapid tests within standard range',
      disclaimer: 'Preliminary Screening Triage — Not a Medical Diagnosis',
      localQueueTitle: 'Recent Local Queue',
      localQueueSubtitle: 'Stored safely in IndexedDB • Tap any card to inspect',
      queueEmpty: 'No local screenings recorded yet. Fill out the form or tap a Quick Test Case.',
      statusPending: 'Pending Sync',
      statusSynced: '✓ Synced'
    },
    hi: {
      brandSubtitle: 'ऑफ़लाइन-प्रथम ग्रामीण स्वास्थ्य स्क्रीनिंग सहायक',
      onlineStatus: 'ऑनलाइन • ऑटो-सिंक सक्रिय',
      offlineStatus: 'ऑफ़लाइन मोड • लोकल कतार',
      serverOfflineStatus: 'PHC सर्वर बंद • स्वतः प्रयास जारी',
      pendingWord: 'लंबित',
      syncNow: 'अभी सिंक करें',
      syncing: 'सिंक हो रहा है...',
      simOffline: 'ऑफ़लाइन डेमो',
      tabScreening: 'फ़ील्ड वर्कर स्क्रीनिंग',
      tabDashboard: 'PHC डॉक्टर ट्रायेज डैशबोर्ड',
      formTitle: 'रोगी स्क्रीनिंग प्रपत्र',
      formSubtitle: 'आशा और एएनएम कार्यकर्ताओं के लिए बहु-परीक्षण ऑफ़लाइन प्रविष्टि',
      clearBtn: 'साफ़ करें',
      presetStripTitle: 'तेज़ डेमो केस:',
      presetNormal: 'सामान्य जाँच',
      presetMalaria: 'मलेरिया + कम SpO2',
      presetAnemia: 'गर्भवती गंभीर एनीमिया',
      presetDiabetes: 'उच्च शुगर / BP',
      patientDetailsHeading: '1. रोगी का विवरण',
      requiredHint: '* आवश्यक फ़ील्ड',
      labelPatientName: 'रोगी का नाम *',
      placeholderName: 'उदा., रमेश कुमार',
      voiceReadyHint: 'नाम या गाँव बोलकर लिखने के लिए माइक दबाएं (ऑनलाइन आवश्यक)',
      voiceOfflineHint: 'ऑफ़लाइन मोड में वॉइस इनपुट बंद है — कृपया टाइप करें',
      voiceUnsupportedHint: 'इस ब्राउज़र में वॉइस इनपुट समर्थित नहीं है — टाइप करें',
      voiceListeningHint: 'सुन रहे हैं... कृपया स्पष्ट बोलें',
      labelAge: 'आयु (वर्ष) *',
      placeholderAge: 'उदा., 45',
      labelGender: 'लिंग *',
      genderMale: 'पुरुष',
      genderFemale: 'महिला',
      genderOther: 'अन्य',
      labelVillage: 'गाँव / वार्ड *',
      placeholderVillage: 'उदा., रामपुर, वार्ड 4',
      vitalsHeading: '2. मुख्य क्लिनिकल वाइटल्स',
      vitalsRefHint: 'सामान्य: 98.6°F • SpO2 ≥95% • 120/80 • 76 bpm',
      labelTemp: 'तापमान (°F) *',
      labelSpo2: 'SpO2 (%) *',
      labelBp: 'रक्तचाप (BP) *',
      labelPulse: 'नब्ज़ (bpm)',
      tempRangeHint: 'उच्च ≥ 101°F',
      spo2RangeHint: 'उच्च < 94%',
      bpRangeHint: '≥140/90 मध्यम • ≥180/120 उच्च',
      pulseRangeHint: 'उच्च ≥120 या ≤45',
      rapidTestsHeading: '3. लक्षित ग्रामीण स्क्रीनिंग जाँच',
      rapidTestsHint: 'वैकल्पिक — फ़ील्ड में की गई जाँच दर्ज करें',
      testGlucoseTitle: 'ब्लड शुगर (ग्लूकोमीटर)',
      glucoseRangeHint: 'उच्च <60 या ≥300 • मध्यम ≥200 RBS',
      testAnemiaTitle: 'एनीमिया / हीमोग्लोबिन (Hb)',
      labelPallor: 'पीलापन (Pallor)',
      hbRangeHint: 'गंभीर <7.0 g/dL • मध्यम <11.0',
      testVectorTitle: 'मलेरिया और डेंगू रैपिड टेस्ट',
      rdtKitTag: 'रैपिड किट',
      labelMalariaRdt: 'मलेरिया',
      labelDengueRdt: 'डेंगू',
      testRespAncTitle: 'श्वसन दर और गर्भवती (ANC)',
      labelPregnant: 'गर्भवती (ANC)',
      respRangeHint: 'उच्च ≥28/मिनट • ANC BP ≥140/90',
      symptomsHeading: '4. देखे गए लक्षण और खतरे के संकेत',
      symptomsHint: 'लागू सभी लक्षण चुनें',
      submitBtn: 'स्क्रीनिंग रिकॉर्ड सहेजें',
      triagePreviewTitle: 'लाइव नियम-आधारित ट्रायेज पूर्वावलोकन',
      ruleEngineTag: 'नियम-आधारित',
      triageAwaiting: 'प्राथमिकता देखने के लिए वाइटल्स या जाँच मान दर्ज करें।',
      triageHighLabel: 'उच्च प्राथमिकता (HIGH)',
      triageModerateLabel: 'मध्यम (MODERATE)',
      triageNormalLabel: 'सामान्य (NORMAL)',
      ruleHighHtml: '<strong>उच्च प्राथमिकता:</strong> तापमान ≥101°F, SpO2 &lt;94%, BP ≥180/120 या &lt;90, Hb &lt;7.0, शुगर &lt;60/≥300, मलेरिया/डेंगू पॉजिटिव, श्वसन ≥28, ANC खतरा',
      ruleModerateHtml: '<strong>मध्यम:</strong> तापमान 99.5–100.9°F, BP ≥140/90, Hb 7–10.9, RBS ≥200/FBS ≥126, खांसी + थकान',
      ruleNormalHtml: '<strong>सामान्य:</strong> सभी जाँच मान सामान्य सीमा के भीतर हैं',
      disclaimer: 'प्रारंभिक स्क्रीनिंग ट्रायेज — यह चिकित्सीय निदान नहीं है',
      localQueueTitle: 'हालिया लोकल कतार',
      localQueueSubtitle: 'IndexedDB में सुरक्षित • विवरण देखने के लिए टैप करें',
      queueEmpty: 'अभी तक कोई रिकॉर्ड दर्ज नहीं है। फ़ॉर्म भरें या तेज़ डेमो केस चुनें।',
      statusPending: 'सिंक लंबित',
      statusSynced: '✓ सिंक हो गया'
    }
  };

  const state = {
    lang: 'en',
    activeTab: 'screening',
    realOnline: navigator.onLine,
    simulateOffline: false,
    isSyncing: false,
    backendReachable: null,
    activeSyncPromise: null,
    queuedSyncOptions: null,
    autoSyncTimerId: null,
    swRegistration: null,
    lastSyncedAt: null,
    selectedGender: 'Male',
    glucoseType: 'Random (RBS)',
    malariaRdt: 'Not Done',
    dengueRdt: 'Not Done',
    selectedSymptoms: new Set(),
    allRecords: [],
    dashFilter: 'ALL',
    searchQuery: '',
    speechRecognition: null,
    isListening: false,
    activeSpeechTarget: null,
    activeDrawerRecordId: null,
    drawerReviewStatus: 'Pending Review'
  };

  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const dom = {};

  function cacheDom() {
    const ids = [
      'brandSubtitle', 'networkStatusPill', 'networkStatusText', 'pendingBadge',
      'pendingCountText', 'syncNowBtn', 'syncNowLabel', 'simulateOfflineToggle',
      'simOfflineLabel', 'langEnBtn', 'langHiBtn', 'tabScreeningBtn',
      'tabDashboardBtn', 'tabScreeningLabel', 'tabDashboardLabel', 'navHighPriorityPill',
      'panelScreening', 'panelDashboard', 'screeningForm', 'formTitle', 'formSubtitle',
      'clearFormBtn', 'clearFormLabel', 'presetStripTitle', 'presetNormalBtn',
      'presetMalariaBtn', 'presetAnemiaBtn', 'presetDiabetesBtn',
      'patientDetailsHeading', 'requiredHint', 'labelPatientName', 'patientName',
      'voiceMicBtn', 'voiceHint', 'labelAge', 'patientAge', 'labelGender',
      'genderMaleBtn', 'genderFemaleBtn', 'genderOtherBtn', 'labelVillage',
      'patientVillage', 'voiceVillageBtn', 'vitalsHeading', 'vitalsRefHint',
      'labelTemp', 'vitalTemp', 'tempStatusTag', 'tempRangeHint', 'labelSpo2',
      'vitalSpo2', 'spo2StatusTag', 'spo2RangeHint', 'labelBp', 'vitalBp',
      'bpStatusTag', 'bpRangeHint', 'labelPulse', 'vitalPulse', 'pulseStatusTag',
      'pulseRangeHint', 'rapidTestsHeading', 'rapidTestsHint', 'testGlucoseTitle',
      'gTypeRbsBtn', 'gTypeFbsBtn', 'testGlucose', 'glucoseRangeHint',
      'testAnemiaTitle', 'testPallor', 'labelPallor', 'testHb', 'hbRangeHint',
      'testVectorTitle', 'rdtKitTag', 'labelMalariaRdt', 'labelDengueRdt',
      'testRespAncTitle', 'testPregnant', 'labelPregnant', 'testRespRate',
      'respRangeHint', 'symptomsHeading', 'symptomsHint', 'symptomChipsContainer',
      'formErrorBanner', 'submitScreeningBtn', 'submitBtnLabel', 'triagePreviewTitle',
      'ruleEngineTag', 'triageBanner', 'triageLevelBadge', 'triageReasonText',
      'liveConditionFlags', 'triageGuidanceText', 'ruleHighDesc', 'ruleModerateDesc',
      'ruleNormalDesc', 'triageDisclaimerText', 'localQueueTitle', 'localQueueSubtitle',
      'localQueueCount', 'recentQueueList', 'loadDemoBtn', 'exportCsvBtn',
      'resetDemoBtn', 'urgentReviewBanner', 'urgentBannerText', 'urgentFilterBtn',
      'kpiTotal', 'kpiTotalMeta', 'kpiHigh', 'kpiHighCard', 'kpiHighMeta',
      'kpiSynced', 'kpiPending', 'kpiPendingCard', 'kpiPendingMeta', 'donutSegments',
      'donutTotalNum', 'legendHighVal', 'legendModerateVal', 'legendNormalVal',
      'barHigh', 'barModerate', 'barNormal', 'conditionSvgChart', 'dashApiStatus',
      'dashLastSynced', 'dashReviewedCount', 'dashHighShare', 'dashboardSearch',
      'dashboardTableBody', 'dashboardEmptyState', 'emptyLoadDemoBtn',
      'countAll', 'countHigh', 'countModerate', 'countNormal',
      'patientDrawerBackdrop', 'patientDrawer', 'drawerPatientName',
      'drawerPatientMeta', 'closeDrawerBtn', 'drawerBodyContent', 'printSlipBtn',
      'saveReviewBtn', 'toastContainer'
    ];
    ids.forEach((id) => {
      dom[id] = document.getElementById(id);
    });
  }

  function isEffectivelyOnline() {
    return Boolean(state.realOnline && !state.simulateOffline);
  }

  function generateUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'sv-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTimestamp(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function parseBp(bpStr) {
    const m = String(bpStr || '').trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (!m) return null;
    return { sys: parseInt(m[1], 10), dia: parseInt(m[2], 10) };
  }

  function showToast(message, type = 'info') {
    if (!dom.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let iconSvg = '';
    if (type === 'success') {
      iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>';
    } else if (type === 'warning') {
      iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
    } else if (type === 'error') {
      iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
    } else {
      iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    }

    toast.innerHTML = `${iconSvg}<span>${escapeHtml(message)}</span>`;
    dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 250);
    }, 3600);
  }

  // ==================== MULTI-TEST RULE-BASED TRIAGE ENGINE ====================
  function evaluateTriage({
    temperature,
    spo2,
    bp,
    pulse_rate,
    resp_rate,
    blood_glucose,
    glucose_type,
    hemoglobin,
    pallor,
    malaria_rdt,
    dengue_rdt,
    is_pregnant,
    symptoms
  }) {
    const symptomList = Array.isArray(symptoms) ? symptoms : Array.from(symptoms || []);
    const hasTemp = typeof temperature === 'number' && !Number.isNaN(temperature);
    const hasSpo2 = typeof spo2 === 'number' && !Number.isNaN(spo2);
    const hasPulse = typeof pulse_rate === 'number' && !Number.isNaN(pulse_rate);
    const hasResp = typeof resp_rate === 'number' && !Number.isNaN(resp_rate);
    const hasGlucose = typeof blood_glucose === 'number' && !Number.isNaN(blood_glucose);
    const hasHb = typeof hemoglobin === 'number' && !Number.isNaN(hemoglobin);
    const parsedBp = parseBp(bp);
    const gType = (glucose_type || 'Random (RBS)').trim();

    const highReasons = [];
    const moderateReasons = [];
    const flags = [];

    if (hasTemp) {
      if (temperature >= 101.0) {
        highReasons.push(`Temp ${temperature.toFixed(1)}°F (>= 101°F)`);
        flags.push('High Fever');
      } else if (temperature >= 99.5 && temperature <= 100.9) {
        moderateReasons.push(`Elevated Temp ${temperature.toFixed(1)}°F (99.5–100.9°F)`);
        flags.push('Low-Grade Fever');
      }
    }

    if (hasSpo2 && spo2 < 94) {
      highReasons.push(`SpO2 ${spo2}% (< 94%)`);
      flags.push('Hypoxia Risk');
    }

    if (hasResp) {
      if (resp_rate >= 28) {
        highReasons.push(`Resp Rate ${resp_rate}/min (>= 28)`);
        flags.push('Tachypnea');
      } else if (resp_rate >= 22) {
        moderateReasons.push(`Resp Rate ${resp_rate}/min (22–27)`);
      }
    }

    if (parsedBp) {
      if (parsedBp.sys >= 180 || parsedBp.dia >= 120) {
        highReasons.push(`BP ${parsedBp.sys}/${parsedBp.dia} (Hypertensive Crisis)`);
        flags.push('Hypertensive Crisis');
      } else if (parsedBp.sys < 90) {
        highReasons.push(`BP ${parsedBp.sys}/${parsedBp.dia} (Hypotension < 90 sys)`);
        flags.push('Hypotension Risk');
      } else if (parsedBp.sys >= 140 || parsedBp.dia >= 90) {
        if (is_pregnant) {
          highReasons.push(`Pregnant + BP ${parsedBp.sys}/${parsedBp.dia} (Pre-eclampsia risk)`);
          flags.push('Maternal Hypertension');
        } else {
          moderateReasons.push(`Elevated BP ${parsedBp.sys}/${parsedBp.dia} (>= 140/90)`);
          flags.push('Elevated BP');
        }
      }
    }

    if (hasPulse) {
      if (pulse_rate >= 120 || pulse_rate <= 45) {
        highReasons.push(`Pulse ${pulse_rate} bpm (Critical rate)`);
        flags.push('Cardiac Rate Alert');
      } else if (pulse_rate >= 101 || pulse_rate <= 54) {
        moderateReasons.push(`Pulse ${pulse_rate} bpm (Borderline)`);
      }
    }

    if (symptomList.includes('Chest Pain')) {
      highReasons.push('Chest Pain reported');
      flags.push('Cardiac Symptom');
    }
    if (symptomList.includes('Breathlessness')) {
      highReasons.push('Breathlessness reported');
      flags.push('Respiratory Distress');
    }
    if (symptomList.includes('Persistent Vomiting')) {
      highReasons.push('Persistent Vomiting (dehydration risk)');
      flags.push('Dehydration Risk');
    }
    if (symptomList.includes('Persistent Cough') && symptomList.includes('Severe Fatigue')) {
      moderateReasons.push('Persistent Cough + Severe Fatigue');
      flags.push('TB/Respiratory Screen');
    }

    if (
      is_pregnant &&
      (symptomList.includes('Blurred Vision / Severe Headache') ||
        symptomList.includes('Pedal Edema (Swelling)'))
    ) {
      highReasons.push('Pregnancy danger signs (headache/edema)');
      flags.push('Maternal Danger Sign');
    } else if (
      symptomList.includes('Blurred Vision / Severe Headache') ||
      symptomList.includes('Pedal Edema (Swelling)')
    ) {
      moderateReasons.push('Headache/Edema reported');
    }

    if (hasGlucose) {
      if (blood_glucose < 60) {
        highReasons.push(`Glucose ${Math.round(blood_glucose)} mg/dL (< 60 hypoglycemia)`);
        flags.push('Hypoglycemia Alert');
      } else if (blood_glucose >= 300) {
        highReasons.push(`Glucose ${Math.round(blood_glucose)} mg/dL (>= 300 severe)`);
        flags.push('Hyperglycemia Alert');
      } else if (
        (gType.startsWith('Fasting') && blood_glucose >= 126) ||
        (!gType.startsWith('Fasting') && blood_glucose >= 200) ||
        blood_glucose < 70
      ) {
        moderateReasons.push(`${gType} Glucose ${Math.round(blood_glucose)} mg/dL`);
        flags.push('Dysglycemia Screen');
      }
    }

    if (hasHb) {
      if (hemoglobin < 7.0) {
        highReasons.push(`Hb ${hemoglobin.toFixed(1)} g/dL (< 7.0 severe anemia)`);
        flags.push('Severe Anemia');
      } else if (hemoglobin < 11.0) {
        moderateReasons.push(`Hb ${hemoglobin.toFixed(1)} g/dL (7.0–10.9 anemia)`);
        flags.push('Anemia Screen');
      }
    }
    if (pallor && !flags.includes('Severe Anemia') && !flags.includes('Anemia Screen')) {
      moderateReasons.push('Clinical pallor noted');
      flags.push('Anemia Screen');
    }

    if (malaria_rdt === 'Positive') {
      highReasons.push('Malaria RDT Positive');
      flags.push('Malaria RDT+');
    }
    if (dengue_rdt === 'Positive') {
      highReasons.push('Dengue RDT Positive');
      flags.push('Dengue RDT+');
    }

    const uniqueFlags = Array.from(new Set(flags));

    if (highReasons.length > 0) {
      return {
        level: 'HIGH PRIORITY',
        reason: highReasons.join(' • '),
        flags: uniqueFlags,
        action: 'Immediate PHC medical officer review & stabilization/referral advised.',
        hasInput: true
      };
    }

    if (moderateReasons.length > 0) {
      return {
        level: 'MODERATE',
        reason: moderateReasons.join(' • '),
        flags: uniqueFlags,
        action: 'Same-day PHC consultation & confirmatory test recommended.',
        hasInput: true
      };
    }

    const hasAnyInput =
      hasTemp ||
      hasSpo2 ||
      Boolean(parsedBp) ||
      hasPulse ||
      hasResp ||
      hasGlucose ||
      hasHb ||
      Boolean(pallor) ||
      Boolean(is_pregnant) ||
      malaria_rdt === 'Negative' ||
      dengue_rdt === 'Negative' ||
      symptomList.length > 0;

    return {
      level: 'NORMAL',
      reason: hasAnyInput
        ? 'All vitals & screened parameters within standard range'
        : I18N[state.lang].triageAwaiting,
      flags: uniqueFlags,
      action: 'Routine preventive counseling & standard home follow-up.',
      hasInput: hasAnyInput
    };
  }

  function getLocalizedTriageLabel(level) {
    const t = I18N[state.lang];
    if (level === 'HIGH PRIORITY') return t.triageHighLabel;
    if (level === 'MODERATE') return t.triageModerateLabel;
    return t.triageNormalLabel;
  }

  function setVitalStatusTag(el, statusClass, label) {
    el.className = 'vital-status-tag' + (statusClass ? ` ${statusClass}` : '');
    el.textContent = label || '—';
  }

  function readFormInputs() {
    const tempVal = dom.vitalTemp.value.trim();
    const spo2Val = dom.vitalSpo2.value.trim();
    const pulseVal = dom.vitalPulse.value.trim();
    const respVal = dom.testRespRate.value.trim();
    const glucoseVal = dom.testGlucose.value.trim();
    const hbVal = dom.testHb.value.trim();

    return {
      temperature: tempVal === '' ? NaN : parseFloat(tempVal),
      spo2: spo2Val === '' ? NaN : parseInt(spo2Val, 10),
      bp: dom.vitalBp.value.trim(),
      pulse_rate: pulseVal === '' ? null : parseInt(pulseVal, 10),
      resp_rate: respVal === '' ? null : parseInt(respVal, 10),
      blood_glucose: glucoseVal === '' ? null : parseFloat(glucoseVal),
      glucose_type: state.glucoseType,
      hemoglobin: hbVal === '' ? null : parseFloat(hbVal),
      pallor: Boolean(dom.testPallor.checked),
      malaria_rdt: state.malariaRdt,
      dengue_rdt: state.dengueRdt,
      is_pregnant: Boolean(dom.testPregnant.checked),
      symptoms: Array.from(state.selectedSymptoms)
    };
  }

  function updateLiveTriagePreview() {
    const data = readFormInputs();
    const result = evaluateTriage(data);

    // Individual vital threshold tags & border alerts
    dom.vitalTemp.classList.remove('alert-high', 'alert-moderate');
    if (Number.isNaN(data.temperature)) {
      setVitalStatusTag(dom.tempStatusTag, '', '—');
    } else if (data.temperature >= 101.0) {
      dom.vitalTemp.classList.add('alert-high');
      setVitalStatusTag(dom.tempStatusTag, 'high', 'High');
    } else if (data.temperature >= 99.5) {
      dom.vitalTemp.classList.add('alert-moderate');
      setVitalStatusTag(dom.tempStatusTag, 'moderate', 'Mod');
    } else {
      setVitalStatusTag(dom.tempStatusTag, 'normal', 'OK');
    }

    dom.vitalSpo2.classList.remove('alert-high');
    if (Number.isNaN(data.spo2)) {
      setVitalStatusTag(dom.spo2StatusTag, '', '—');
    } else if (data.spo2 < 94) {
      dom.vitalSpo2.classList.add('alert-high');
      setVitalStatusTag(dom.spo2StatusTag, 'high', 'Low');
    } else {
      setVitalStatusTag(dom.spo2StatusTag, 'normal', 'OK');
    }

    const bpObj = parseBp(data.bp);
    dom.vitalBp.classList.remove('alert-high', 'alert-moderate');
    if (!bpObj) {
      setVitalStatusTag(dom.bpStatusTag, '', '—');
    } else if (
      bpObj.sys >= 180 ||
      bpObj.dia >= 120 ||
      bpObj.sys < 90 ||
      (data.is_pregnant && (bpObj.sys >= 140 || bpObj.dia >= 90))
    ) {
      dom.vitalBp.classList.add('alert-high');
      setVitalStatusTag(dom.bpStatusTag, 'high', 'Alert');
    } else if (bpObj.sys >= 140 || bpObj.dia >= 90) {
      dom.vitalBp.classList.add('alert-moderate');
      setVitalStatusTag(dom.bpStatusTag, 'moderate', 'High');
    } else {
      setVitalStatusTag(dom.bpStatusTag, 'normal', 'OK');
    }

    dom.vitalPulse.classList.remove('alert-high', 'alert-moderate');
    if (data.pulse_rate === null || Number.isNaN(data.pulse_rate)) {
      setVitalStatusTag(dom.pulseStatusTag, '', '—');
    } else if (data.pulse_rate >= 120 || data.pulse_rate <= 45) {
      dom.vitalPulse.classList.add('alert-high');
      setVitalStatusTag(dom.pulseStatusTag, 'high', 'Alert');
    } else if (data.pulse_rate >= 101 || data.pulse_rate <= 54) {
      dom.vitalPulse.classList.add('alert-moderate');
      setVitalStatusTag(dom.pulseStatusTag, 'moderate', 'Border');
    } else {
      setVitalStatusTag(dom.pulseStatusTag, 'normal', 'OK');
    }

    dom.triageBanner.classList.remove('normal', 'moderate', 'high');
    if (result.level === 'HIGH PRIORITY') dom.triageBanner.classList.add('high');
    else if (result.level === 'MODERATE') dom.triageBanner.classList.add('moderate');
    else dom.triageBanner.classList.add('normal');

    dom.triageLevelBadge.textContent = getLocalizedTriageLabel(result.level);
    dom.triageReasonText.textContent = result.reason;
    dom.triageGuidanceText.textContent = result.action;

    if (result.flags.length > 0) {
      dom.liveConditionFlags.innerHTML = result.flags
        .map((f) => `<span class="flag-chip">${escapeHtml(f)}</span>`)
        .join('');
      dom.liveConditionFlags.classList.remove('hidden');
    } else {
      dom.liveConditionFlags.innerHTML = '';
      dom.liveConditionFlags.classList.add('hidden');
    }
  }

  // ==================== BILINGUAL TRANSLATION ====================
  function applyLanguage() {
    const t = I18N[state.lang];
    document.documentElement.lang = state.lang === 'hi' ? 'hi' : 'en';

    dom.langEnBtn.classList.toggle('active', state.lang === 'en');
    dom.langHiBtn.classList.toggle('active', state.lang === 'hi');

    dom.brandSubtitle.textContent = t.brandSubtitle;
    dom.simOfflineLabel.textContent = t.simOffline;
    dom.tabScreeningLabel.textContent = t.tabScreening;
    dom.tabDashboardLabel.textContent = t.tabDashboard;

    dom.formTitle.textContent = t.formTitle;
    dom.formSubtitle.textContent = t.formSubtitle;
    dom.clearFormLabel.textContent = t.clearBtn;
    dom.presetStripTitle.textContent = t.presetStripTitle;
    dom.presetNormalBtn.textContent = t.presetNormal;
    dom.presetMalariaBtn.textContent = t.presetMalaria;
    dom.presetAnemiaBtn.textContent = t.presetAnemia;
    dom.presetDiabetesBtn.textContent = t.presetDiabetes;

    dom.patientDetailsHeading.textContent = t.patientDetailsHeading;
    dom.requiredHint.textContent = t.requiredHint;
    dom.labelPatientName.textContent = t.labelPatientName;
    dom.patientName.placeholder = t.placeholderName;
    dom.voiceMicBtn.setAttribute(
      'aria-label',
      state.lang === 'hi' ? 'रोगी के नाम के लिए वॉइस इनपुट' : 'Voice input for patient name'
    );
    dom.voiceVillageBtn.setAttribute(
      'aria-label',
      state.lang === 'hi' ? 'गाँव या वार्ड के लिए वॉइस इनपुट' : 'Voice input for village or ward'
    );
    dom.labelAge.textContent = t.labelAge;
    dom.patientAge.placeholder = t.placeholderAge;
    dom.labelGender.textContent = t.labelGender;
    dom.genderMaleBtn.textContent = t.genderMale;
    dom.genderFemaleBtn.textContent = t.genderFemale;
    dom.genderOtherBtn.textContent = t.genderOther;
    dom.labelVillage.textContent = t.labelVillage;
    dom.patientVillage.placeholder = t.placeholderVillage;

    dom.vitalsHeading.textContent = t.vitalsHeading;
    dom.vitalsRefHint.textContent = t.vitalsRefHint;
    dom.labelTemp.textContent = t.labelTemp;
    dom.labelSpo2.textContent = t.labelSpo2;
    dom.labelBp.textContent = t.labelBp;
    dom.labelPulse.textContent = t.labelPulse;
    dom.tempRangeHint.textContent = t.tempRangeHint;
    dom.spo2RangeHint.textContent = t.spo2RangeHint;
    dom.bpRangeHint.textContent = t.bpRangeHint;
    dom.pulseRangeHint.textContent = t.pulseRangeHint;

    dom.rapidTestsHeading.textContent = t.rapidTestsHeading;
    dom.rapidTestsHint.textContent = t.rapidTestsHint;
    dom.testGlucoseTitle.textContent = t.testGlucoseTitle;
    dom.glucoseRangeHint.textContent = t.glucoseRangeHint;
    dom.testAnemiaTitle.textContent = t.testAnemiaTitle;
    dom.labelPallor.textContent = t.labelPallor;
    dom.hbRangeHint.textContent = t.hbRangeHint;
    dom.testVectorTitle.textContent = t.testVectorTitle;
    dom.rdtKitTag.textContent = t.rdtKitTag;
    dom.labelMalariaRdt.textContent = t.labelMalariaRdt;
    dom.labelDengueRdt.textContent = t.labelDengueRdt;
    dom.testRespAncTitle.textContent = t.testRespAncTitle;
    dom.labelPregnant.textContent = t.labelPregnant;
    dom.respRangeHint.textContent = t.respRangeHint;

    dom.symptomsHeading.textContent = t.symptomsHeading;
    dom.symptomsHint.textContent = t.symptomsHint;
    dom.submitBtnLabel.textContent = t.submitBtn;

    dom.triagePreviewTitle.textContent = t.triagePreviewTitle;
    dom.ruleEngineTag.textContent = t.ruleEngineTag;
    dom.ruleHighDesc.innerHTML = t.ruleHighHtml;
    dom.ruleModerateDesc.innerHTML = t.ruleModerateHtml;
    dom.ruleNormalDesc.innerHTML = t.ruleNormalHtml;
    dom.triageDisclaimerText.textContent = t.disclaimer;

    dom.localQueueTitle.textContent = t.localQueueTitle;
    dom.localQueueSubtitle.textContent = t.localQueueSubtitle;

    const chipButtons = dom.symptomChipsContainer.querySelectorAll('.symptom-chip');
    chipButtons.forEach((btn) => {
      const key = btn.dataset.symptom;
      const meta = SYMPTOM_META.find((m) => m.key === key);
      if (meta) {
        btn.querySelector('.chip-label').textContent = state.lang === 'hi' ? meta.hi : meta.en;
        btn.classList.toggle('danger-chip', meta.highRisk);
      }
    });

    updateNetworkAndVoiceUI();
    updateLiveTriagePreview();
    renderRecentQueue();
  }

  // ==================== NETWORK, VOICE & SYNC STATUS UI ====================
  function updateNetworkAndVoiceUI() {
    state.realOnline = navigator.onLine;
    const t = I18N[state.lang];
    const online = isEffectivelyOnline();
    const serverOffline = online && state.backendReachable === false;
    const syncedOnline = online && !serverOffline;

    dom.networkStatusPill.classList.toggle('online', syncedOnline);
    dom.networkStatusPill.classList.toggle('server-offline', serverOffline);
    dom.networkStatusPill.classList.toggle('offline', !online);
    dom.networkStatusText.textContent = !online
      ? t.offlineStatus
      : serverOffline
        ? t.serverOfflineStatus
        : t.onlineStatus;

    dom.syncNowBtn.classList.toggle('syncing', state.isSyncing);
    dom.syncNowLabel.textContent = state.isSyncing ? t.syncing : t.syncNow;

    const micButtons = [dom.voiceMicBtn, dom.voiceVillageBtn];
    if (!SpeechRecognitionCtor) {
      micButtons.forEach((b) => {
        b.disabled = true;
        b.title = t.voiceUnsupportedHint;
      });
      dom.voiceHint.textContent = t.voiceUnsupportedHint;
    } else if (!online) {
      if (state.isListening && state.speechRecognition) {
        try {
          state.speechRecognition.abort();
        } catch (_) {}
      }
      micButtons.forEach((b) => {
        b.disabled = true;
        b.classList.remove('listening');
        b.title = t.voiceOfflineHint;
      });
      dom.voiceHint.textContent = t.voiceOfflineHint;
    } else {
      micButtons.forEach((b) => {
        b.disabled = false;
        b.title = t.voiceReadyHint;
      });
      if (!state.isListening) {
        dom.voiceHint.textContent = t.voiceReadyHint;
      }
    }

    const pendingCount = state.allRecords.filter((r) => r.sync_status === 'pending').length;
    dom.pendingCountText.textContent = `${pendingCount} ${t.pendingWord}`;
    dom.pendingBadge.classList.toggle('has-pending', pendingCount > 0);
    dom.pendingBadge.classList.toggle('zero', pendingCount === 0);

    if (!online) {
      dom.dashApiStatus.textContent = 'Offline (Local Cache)';
      dom.dashApiStatus.style.color = '#991B1B';
    } else if (state.backendReachable === true) {
      dom.dashApiStatus.textContent = 'Connected (FastAPI + SQLite)';
      dom.dashApiStatus.style.color = '#065F46';
    } else {
      dom.dashApiStatus.textContent = 'PHC Server Offline (Queued)';
      dom.dashApiStatus.style.color = '#92400E';
    }
  }

  // ==================== WEB SPEECH API VOICE INPUT ====================
  function toggleVoiceDictation(targetInput, triggerBtn) {
    if (!SpeechRecognitionCtor || !isEffectivelyOnline()) return;

    if (state.isListening && state.speechRecognition) {
      state.speechRecognition.stop();
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    state.speechRecognition = recognition;
    state.activeSpeechTarget = triggerBtn;
    recognition.lang = state.lang === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      state.isListening = true;
      triggerBtn.classList.add('listening');
      dom.voiceHint.textContent = I18N[state.lang].voiceListeningHint;
    };

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        targetInput.value = transcript;
        targetInput.focus();
        showToast(`Voice captured: "${transcript}"`, 'success');
      }
    };

    recognition.onerror = (event) => {
      const code = event.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        showToast('Microphone permission denied by browser.', 'warning');
      } else if (code === 'network') {
        showToast('Speech service unreachable — please type manually.', 'warning');
      } else if (code !== 'aborted' && code !== 'no-speech') {
        showToast(`Voice input stopped (${code}).`, 'info');
      }
    };

    recognition.onend = () => {
      state.isListening = false;
      dom.voiceMicBtn.classList.remove('listening');
      dom.voiceVillageBtn.classList.remove('listening');
      updateNetworkAndVoiceUI();
    };

    try {
      recognition.start();
    } catch (_) {
      state.isListening = false;
      triggerBtn.classList.remove('listening');
    }
  }

  // ==================== DATA LOADING & SYNC ENGINE ====================
  async function apiFetch(path, options = {}, timeoutMs = null) {
    const effectiveTimeout = timeoutMs ?? (IS_LOCAL_HOST ? 4500 : 15000);
    const candidates = [resolvedApiBase];
    if (resolvedApiBase && resolvedApiBase.includes('://localhost:')) {
      candidates.push(resolvedApiBase.replace('://localhost:', '://127.0.0.1:'));
    } else if (resolvedApiBase && resolvedApiBase.includes('://127.0.0.1:')) {
      candidates.push(resolvedApiBase.replace('://127.0.0.1:', '://localhost:'));
    }

    let lastErr = null;
    for (const base of candidates) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), effectiveTimeout);
      try {
        const resp = await fetch(`${base}${path}`, {
          cache: 'no-store',
          ...options,
          signal: controller.signal
        });
        clearTimeout(timer);
        resolvedApiBase = base;
        return resp;
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
      }
    }
    throw lastErr || new Error('PHC API unreachable');
  }

  function toNullableInt(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = parseInt(val, 10);
    return Number.isNaN(n) ? null : n;
  }

  function toNullableFloat(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = parseFloat(val);
    return Number.isNaN(n) ? null : Number(n.toFixed(1));
  }

  function sanitizeRecordForSync(r) {
    const bpMatch = String(r.bp || '').trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    const cleanBp = bpMatch ? `${bpMatch[1]}/${bpMatch[2]}` : '120/80';
    const validTriage = ['HIGH PRIORITY', 'MODERATE', 'NORMAL'].includes(r.triage_level)
      ? r.triage_level
      : null;

    return {
      record_id: String(r.record_id || generateUuid()).trim(),
      patient_name: String(r.patient_name || 'Unknown Patient').trim().slice(0, 160),
      age: Math.min(125, Math.max(0, toNullableInt(r.age) ?? 0)),
      gender: String(r.gender || 'Other').trim().slice(0, 32),
      village: String(r.village || 'Unknown Village').trim().slice(0, 160),
      temperature: toNullableFloat(r.temperature) ?? 98.6,
      spo2: Math.min(100, Math.max(30, toNullableInt(r.spo2) ?? 98)),
      bp: cleanBp,
      pulse_rate: toNullableInt(r.pulse_rate),
      resp_rate: toNullableInt(r.resp_rate),
      blood_glucose: toNullableFloat(r.blood_glucose),
      glucose_type: String(r.glucose_type || 'Random (RBS)').trim().slice(0, 32),
      hemoglobin: toNullableFloat(r.hemoglobin),
      pallor: Boolean(r.pallor),
      malaria_rdt: String(r.malaria_rdt || 'Not Done').trim().slice(0, 32),
      dengue_rdt: String(r.dengue_rdt || 'Not Done').trim().slice(0, 32),
      is_pregnant: Boolean(r.is_pregnant),
      symptoms: Array.isArray(r.symptoms) ? r.symptoms.map((s) => String(s)) : [],
      triage_level: validTriage,
      triage_reason: r.triage_reason ? String(r.triage_reason) : null,
      condition_flags: Array.isArray(r.condition_flags) ? r.condition_flags.map((f) => String(f)) : [],
      recommended_action: r.recommended_action ? String(r.recommended_action) : '',
      review_status: ['Pending Review', 'Reviewed', 'Referred to CHC'].includes(r.review_status)
        ? r.review_status
        : 'Pending Review',
      phc_note: r.phc_note ? String(r.phc_note) : '',
      created_at: r.created_at ? String(r.created_at) : null
    };
  }

  async function requestBackgroundSync() {
    try {
      if (state.swRegistration && 'sync' in state.swRegistration) {
        await state.swRegistration.sync.register('swasth-vani-sync');
      }
    } catch (_) {
      // Background Sync API unavailable in this browser; watchdog handles retry cleanly
    }
  }

  async function refreshAllData({ fetchBackend = true } = {}) {
    let localRecords = [];
    try {
      localRecords = await window.SwasthDB.getAllRecords();
    } catch (err) {
      console.error('IndexedDB read failed:', err);
    }

    if (fetchBackend && isEffectivelyOnline()) {
      try {
        const resp = await apiFetch('/api/records');
        if (resp.ok) {
          const data = await resp.json();
          state.backendReachable = true;
          const serverRecords = Array.isArray(data.records) ? data.records : [];
          await window.SwasthDB.mergeSyncedRecords(serverRecords);
          localRecords = await window.SwasthDB.getAllRecords();
        } else {
          state.backendReachable = false;
        }
      } catch (_) {
        state.backendReachable = false;
      }
    } else if (!isEffectivelyOnline()) {
      state.backendReachable = false;
    }

    if (!state.lastSyncedAt && localRecords.length > 0) {
      const latestSynced = localRecords
        .filter((r) => r.sync_status === 'synced' && r.synced_at)
        .sort((a, b) => Date.parse(b.synced_at || '') - Date.parse(a.synced_at || ''))[0];
      if (latestSynced) {
        state.lastSyncedAt = latestSynced.synced_at;
      }
    }

    state.allRecords = localRecords;
    renderAllViews();
  }

  async function syncPendingScreeningsBatch(pendingRecords) {
    const payload = pendingRecords.map(sanitizeRecordForSync);
    const resp = await apiFetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (resp.ok) {
      const result = await resp.json();
      return Array.isArray(result.synced_ids)
        ? result.synced_ids
        : payload.map((p) => p.record_id);
    }

    // Fallback: isolate any single legacy/corrupted record on 422 without blocking valid records
    if (resp.status === 422 && payload.length > 1) {
      const syncedIds = [];
      for (const singleItem of payload) {
        try {
          const singleResp = await apiFetch('/api/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(singleItem)
          });
          if (singleResp.ok) {
            syncedIds.push(singleItem.record_id);
          } else {
            console.warn('Skipped malformed pending record during sync:', singleItem.record_id, singleResp.status);
          }
        } catch (err) {
          throw err;
        }
      }
      if (syncedIds.length > 0) return syncedIds;
    }

    throw new Error(`Sync HTTP ${resp.status}`);
  }

  async function flushPendingReviews() {
    if (typeof window.SwasthDB.getPendingReviewRecords !== 'function') return 0;
    const pendingReviews = await window.SwasthDB.getPendingReviewRecords();
    let updatedCount = 0;

    for (const rec of pendingReviews) {
      const resp = await apiFetch(`/api/records/${encodeURIComponent(rec.record_id)}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          review_status: rec.review_status || 'Pending Review',
          phc_note: rec.phc_note || ''
        })
      });
      if (resp.ok) {
        await window.SwasthDB.updateRecordReview(rec.record_id, rec.review_status, rec.phc_note, {
          reviewPending: false
        });
        updatedCount += 1;
      } else if (resp.status === 404) {
        await window.SwasthDB.updateRecordReview(rec.record_id, rec.review_status, rec.phc_note, {
          reviewPending: false
        });
      }
    }

    return updatedCount;
  }

  async function executeSyncPass({ auto = false, silent = false } = {}) {
    state.realOnline = navigator.onLine;
    if (!isEffectivelyOnline()) {
      if (!silent) {
        showToast('Offline Mode — records remain safely queued in IndexedDB.', 'warning');
      }
      return;
    }

    let pending = [];
    let pendingReviews = [];
    try {
      pending = await window.SwasthDB.getPendingRecords();
      if (typeof window.SwasthDB.getPendingReviewRecords === 'function') {
        pendingReviews = await window.SwasthDB.getPendingReviewRecords();
      }
    } catch (err) {
      console.error('Failed to read pending records:', err);
      return;
    }

    if (pending.length === 0 && pendingReviews.length === 0) {
      await refreshAllData({ fetchBackend: true });
      if (!auto && !silent) {
        if (state.backendReachable) {
          showToast('All local records are already synced with PHC.', 'success');
        } else {
          showToast('PHC FastAPI server unreachable — retrying automatically.', 'warning');
        }
      }
      return;
    }

    state.isSyncing = true;
    updateNetworkAndVoiceUI();

    try {
      let syncedCount = 0;
      let reviewCount = 0;

      if (pending.length > 0) {
        const syncedIds = await syncPendingScreeningsBatch(pending);
        const syncedAt = new Date().toISOString();
        await window.SwasthDB.markRecordsSynced(syncedIds, syncedAt);
        state.lastSyncedAt = syncedAt;
        syncedCount = syncedIds.length;
      }

      if (pendingReviews.length > 0) {
        reviewCount = await flushPendingReviews();
      }

      state.backendReachable = true;
      await refreshAllData({ fetchBackend: true });

      const totalSynced = syncedCount + reviewCount;
      if (totalSynced > 0 && !silent) {
        const noun = syncedCount === 1 ? 'Record' : 'Records';
        if (syncedCount > 0) {
          showToast(
            auto ? `Auto-Synced ${syncedCount} ${noun}!` : `Synced ${syncedCount} ${noun} to PHC Server!`,
            'success'
          );
        } else {
          showToast(
            auto ? `Auto-Synced ${reviewCount} PHC review update(s)!` : `Synced ${reviewCount} PHC review update(s)!`,
            'success'
          );
        }
      }
    } catch (err) {
      console.warn('Sync unreachable, staying safely queued:', err);
      state.backendReachable = false;
      requestBackgroundSync();
      if (!silent) {
        showToast('Saved Offline to IndexedDB (PHC server unreachable — auto-retry active)', 'warning');
      }
      await refreshAllData({ fetchBackend: false });
    } finally {
      state.isSyncing = false;
      updateNetworkAndVoiceUI();
    }
  }

  async function syncPendingRecords({ auto = false, silent = false } = {}) {
    if (state.activeSyncPromise) {
      // Never drop concurrent sync requests; queue another pass with strongest feedback intent
      state.queuedSyncOptions = state.queuedSyncOptions
        ? {
            auto: state.queuedSyncOptions.auto && auto,
            silent: state.queuedSyncOptions.silent && silent
          }
        : { auto, silent };
      return state.activeSyncPromise;
    }

    state.activeSyncPromise = (async () => {
      let nextOpts = { auto, silent };
      while (nextOpts) {
        state.queuedSyncOptions = null;
        await executeSyncPass(nextOpts);
        nextOpts = state.queuedSyncOptions;
      }
    })();

    try {
      await state.activeSyncPromise;
    } finally {
      state.activeSyncPromise = null;
      state.queuedSyncOptions = null;
    }
  }

  async function checkHealthAndAutoSync() {
    state.realOnline = navigator.onLine;
    if (!isEffectivelyOnline() || state.activeSyncPromise) {
      updateNetworkAndVoiceUI();
      return;
    }

    const hasPendingScreenings = state.allRecords.some((r) => r.sync_status === 'pending');
    const hasPendingReviews = state.allRecords.some(
      (r) => r.sync_status === 'synced' && r.review_pending === true
    );
    const wasUnreachable = state.backendReachable === false;

    if (!hasPendingScreenings && !hasPendingReviews && state.backendReachable === true) {
      return;
    }

    try {
      const resp = await apiFetch('/api/health', {}, 2500);
      if (!resp.ok) throw new Error('Health check failed');
      state.backendReachable = true;

      if (hasPendingScreenings || hasPendingReviews) {
        await syncPendingRecords({ auto: true, silent: false });
      } else if (wasUnreachable) {
        await refreshAllData({ fetchBackend: true });
      } else {
        updateNetworkAndVoiceUI();
      }
    } catch (_) {
      const changed = state.backendReachable !== false;
      state.backendReachable = false;
      if (changed) {
        updateNetworkAndVoiceUI();
      }
    }
  }

  function startAutoSyncWatchdog() {
    if (state.autoSyncTimerId) {
      clearInterval(state.autoSyncTimerId);
    }
    state.autoSyncTimerId = window.setInterval(checkHealthAndAutoSync, 4000);
  }

  // ==================== FORM PRESETS, VALIDATION & SUBMISSION ====================
  function showFormError(msg) {
    dom.formErrorBanner.textContent = msg;
    dom.formErrorBanner.classList.remove('hidden');
  }

  function clearFormError() {
    dom.formErrorBanner.textContent = '';
    dom.formErrorBanner.classList.add('hidden');
  }

  function setGenderSelection(gender) {
    state.selectedGender = gender;
    document.querySelectorAll('.gender-pill').forEach((btn) => {
      const active = btn.dataset.gender === gender;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });
  }

  function setGlucoseType(gType) {
    state.glucoseType = gType;
    dom.gTypeRbsBtn.classList.toggle('active', gType === 'Random (RBS)');
    dom.gTypeFbsBtn.classList.toggle('active', gType === 'Fasting (FBS)');
    updateLiveTriagePreview();
  }

  function setRdtSelection(kind, val) {
    if (kind === 'malaria') state.malariaRdt = val;
    if (kind === 'dengue') state.dengueRdt = val;
    document.querySelectorAll(`.rdt-pills[data-rdt="${kind}"] .rdt-pill`).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.val === val);
    });
    updateLiveTriagePreview();
  }

  function resetScreeningForm() {
    dom.screeningForm.reset();
    clearFormError();
    setGenderSelection('Male');
    setGlucoseType('Random (RBS)');
    setRdtSelection('malaria', 'Not Done');
    setRdtSelection('dengue', 'Not Done');
    dom.testPallor.checked = false;
    dom.testPregnant.checked = false;
    state.selectedSymptoms.clear();

    dom.symptomChipsContainer.querySelectorAll('.symptom-chip').forEach((chip) => {
      chip.classList.remove('active');
      chip.setAttribute('aria-pressed', 'false');
    });

    updateLiveTriagePreview();
  }

  function applyQuickPreset(presetKey) {
    const p = QUICK_PRESETS[presetKey];
    if (!p) return;
    resetScreeningForm();

    dom.patientName.value = p.patient_name;
    dom.patientAge.value = String(p.age);
    setGenderSelection(p.gender);
    dom.patientVillage.value = p.village;
    dom.vitalTemp.value = String(p.temperature);
    dom.vitalSpo2.value = String(p.spo2);
    dom.vitalBp.value = p.bp;
    dom.vitalPulse.value = p.pulse_rate != null ? String(p.pulse_rate) : '';
    dom.testRespRate.value = p.resp_rate != null ? String(p.resp_rate) : '';
    dom.testGlucose.value = p.blood_glucose != null ? String(p.blood_glucose) : '';
    setGlucoseType(p.glucose_type || 'Random (RBS)');
    dom.testHb.value = p.hemoglobin != null ? String(p.hemoglobin) : '';
    dom.testPallor.checked = Boolean(p.pallor);
    setRdtSelection('malaria', p.malaria_rdt || 'Not Done');
    setRdtSelection('dengue', p.dengue_rdt || 'Not Done');
    dom.testPregnant.checked = Boolean(p.is_pregnant);

    (p.symptoms || []).forEach((sym) => {
      state.selectedSymptoms.add(sym);
    });
    dom.symptomChipsContainer.querySelectorAll('.symptom-chip').forEach((chip) => {
      const active = state.selectedSymptoms.has(chip.dataset.symptom);
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    });

    updateLiveTriagePreview();
    showToast(`Loaded "${p.patient_name}" test scenario — click Save to queue or sync.`, 'info');
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    clearFormError();

    const patientName = dom.patientName.value.trim();
    const ageVal = dom.patientAge.value.trim();
    const age = parseInt(ageVal, 10);
    const village = dom.patientVillage.value.trim();
    const tempVal = dom.vitalTemp.value.trim();
    const temperature = parseFloat(tempVal);
    const spo2Val = dom.vitalSpo2.value.trim();
    const spo2 = parseInt(spo2Val, 10);
    const rawBp = dom.vitalBp.value.trim();
    const bpMatch = rawBp.match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);

    const inputs = readFormInputs();

    if (!patientName) {
      showFormError('Please enter the patient name.');
      dom.patientName.focus();
      return;
    }
    if (ageVal === '' || Number.isNaN(age) || age < 0 || age > 125) {
      showFormError('Please enter a valid age between 0 and 125.');
      dom.patientAge.focus();
      return;
    }
    if (!village) {
      showFormError('Please enter the village or ward name.');
      dom.patientVillage.focus();
      return;
    }
    if (tempVal === '' || Number.isNaN(temperature) || temperature < 85 || temperature > 115) {
      showFormError('Please enter a valid temperature in °F (85–115).');
      dom.vitalTemp.focus();
      return;
    }
    if (spo2Val === '' || Number.isNaN(spo2) || spo2 < 30 || spo2 > 100) {
      showFormError('Please enter a valid SpO2 percentage (30–100%).');
      dom.vitalSpo2.focus();
      return;
    }
    if (!bpMatch) {
      showFormError('Please enter Blood Pressure in systolic/diastolic format (e.g., 120/80).');
      dom.vitalBp.focus();
      return;
    }
    if (inputs.pulse_rate !== null && (inputs.pulse_rate < 25 || inputs.pulse_rate > 240)) {
      showFormError('Pulse rate must be between 25 and 240 bpm.');
      dom.vitalPulse.focus();
      return;
    }
    if (inputs.resp_rate !== null && (inputs.resp_rate < 6 || inputs.resp_rate > 70)) {
      showFormError('Respiratory rate must be between 6 and 70 /min.');
      dom.testRespRate.focus();
      return;
    }
    if (inputs.blood_glucose !== null && (inputs.blood_glucose < 20 || inputs.blood_glucose > 800)) {
      showFormError('Blood glucose must be between 20 and 800 mg/dL.');
      dom.testGlucose.focus();
      return;
    }
    if (inputs.hemoglobin !== null && (inputs.hemoglobin < 2 || inputs.hemoglobin > 22)) {
      showFormError('Hemoglobin (Hb) must be between 2.0 and 22.0 g/dL.');
      dom.testHb.focus();
      return;
    }

    const normalizedBp = `${bpMatch[1]}/${bpMatch[2]}`;
    const triage = evaluateTriage({ ...inputs, bp: normalizedBp });

    const newRecord = {
      record_id: generateUuid(),
      patient_name: patientName,
      age,
      gender: state.selectedGender,
      village,
      temperature: Number(temperature.toFixed(1)),
      spo2,
      bp: normalizedBp,
      pulse_rate: inputs.pulse_rate,
      resp_rate: inputs.resp_rate,
      blood_glucose: inputs.blood_glucose !== null ? Number(inputs.blood_glucose.toFixed(1)) : null,
      glucose_type: inputs.glucose_type,
      hemoglobin: inputs.hemoglobin !== null ? Number(inputs.hemoglobin.toFixed(1)) : null,
      pallor: inputs.pallor,
      malaria_rdt: inputs.malaria_rdt,
      dengue_rdt: inputs.dengue_rdt,
      is_pregnant: inputs.is_pregnant,
      symptoms: inputs.symptoms,
      triage_level: triage.level,
      triage_reason: triage.reason,
      condition_flags: triage.flags,
      recommended_action: triage.action,
      review_status: 'Pending Review',
      phc_note: '',
      created_at: new Date().toISOString(),
      synced_at: null,
      sync_status: 'pending'
    };

    try {
      await window.SwasthDB.saveRecord(newRecord);
      resetScreeningForm();
      await refreshAllData({ fetchBackend: false });

      if (isEffectivelyOnline()) {
        await syncPendingRecords({ auto: false, silent: true });
        const refreshed = state.allRecords.find((r) => r.record_id === newRecord.record_id);
        if (refreshed && refreshed.sync_status === 'synced') {
          showToast('Saved & Synced to PHC Server!', 'success');
        } else {
          showToast('Saved Offline to IndexedDB', 'warning');
        }
      } else {
        showToast('Saved Offline to IndexedDB', 'warning');
      }
    } catch (err) {
      console.error('Failed to save screening record:', err);
      showFormError('Could not save record locally. Please ensure browser storage is available.');
    }
  }

  // ==================== RENDERING: BADGES, QUEUE, SVG CHARTS & TABLE ====================
  function renderTriageBadgeHtml(level) {
    if (level === 'HIGH PRIORITY') return '<span class="badge badge-high">HIGH PRIORITY</span>';
    if (level === 'MODERATE') return '<span class="badge badge-moderate">MODERATE</span>';
    return '<span class="badge badge-normal">NORMAL</span>';
  }

  function renderSyncBadgeHtml(syncStatus) {
    const t = I18N[state.lang];
    if (syncStatus === 'synced') {
      return `<span class="badge badge-synced">${escapeHtml(t.statusSynced)}</span>`;
    }
    return `<span class="badge badge-pending">${escapeHtml(t.statusPending)}</span>`;
  }

  function renderReviewBadgeHtml(reviewStatus) {
    if (reviewStatus === 'Reviewed') {
      return '<span class="badge badge-reviewed">Reviewed</span>';
    }
    if (reviewStatus === 'Referred to CHC') {
      return '<span class="badge badge-high">Referred CHC</span>';
    }
    return '<span class="badge badge-pending">Unreviewed</span>';
  }

  function buildExtraTestsSummary(rec) {
    const parts = [];
    if (rec.pulse_rate != null) parts.push(`HR ${rec.pulse_rate}`);
    if (rec.blood_glucose != null) parts.push(`Sugar ${rec.blood_glucose}`);
    if (rec.hemoglobin != null) parts.push(`Hb ${rec.hemoglobin}`);
    if (rec.malaria_rdt === 'Positive') parts.push('Malaria+');
    if (rec.dengue_rdt === 'Positive') parts.push('Dengue+');
    if (rec.is_pregnant) parts.push('ANC');
    return parts;
  }

  function renderRecentQueue() {
    const t = I18N[state.lang];
    const recent = state.allRecords.slice(0, 8);
    dom.localQueueCount.textContent = String(state.allRecords.length);

    if (recent.length === 0) {
      dom.recentQueueList.innerHTML = `<div class="queue-empty">${escapeHtml(t.queueEmpty)}</div>`;
      return;
    }

    dom.recentQueueList.innerHTML = recent
      .map((rec) => {
        const tierClass =
          rec.triage_level === 'HIGH PRIORITY'
            ? 'is-high'
            : rec.triage_level === 'MODERATE'
              ? 'is-moderate'
              : 'is-normal';

        const extras = buildExtraTestsSummary(rec);
        const flags = Array.isArray(rec.condition_flags) ? rec.condition_flags.slice(0, 3) : [];

        return `
          <div class="queue-item ${tierClass}" data-record-id="${escapeHtml(rec.record_id)}" role="button" tabindex="0">
            <div class="queue-item-top">
              <div>
                <div class="queue-patient-name">${escapeHtml(rec.patient_name)}</div>
                <div class="queue-patient-sub">${escapeHtml(rec.age)}y • ${escapeHtml(rec.gender)} • ${escapeHtml(rec.village)}</div>
              </div>
              <div class="queue-badges">
                ${renderTriageBadgeHtml(rec.triage_level)}
                ${renderSyncBadgeHtml(rec.sync_status)}
              </div>
            </div>
            <div class="queue-vitals-row">
              <span class="tabular-nums">${escapeHtml(rec.temperature)}°F • SpO2 ${escapeHtml(rec.spo2)}% • BP ${escapeHtml(rec.bp)}${extras.length ? ' • ' + escapeHtml(extras.join(' • ')) : ''}</span>
              <span>${escapeHtml(formatTimestamp(rec.created_at))}</span>
            </div>
            ${flags.length ? `<div class="queue-flags-line">${flags.map((f) => `<span class="symptom-mini-tag flag">${escapeHtml(f)}</span>`).join('')}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  function renderDonutChart(high, moderate, normal) {
    const total = high + moderate + normal;
    dom.donutTotalNum.textContent = String(total);

    const pct = (val) => (total > 0 ? Math.round((val / total) * 100) : 0);
    const highPct = pct(high);
    const modPct = pct(moderate);
    const normPct = pct(normal);

    dom.legendHighVal.textContent = `${high} (${highPct}%)`;
    dom.legendModerateVal.textContent = `${moderate} (${modPct}%)`;
    dom.legendNormalVal.textContent = `${normal} (${normPct}%)`;

    dom.barHigh.style.width = `${highPct}%`;
    dom.barModerate.style.width = `${modPct}%`;
    dom.barNormal.style.width = `${normPct}%`;

    dom.donutSegments.innerHTML = '';
    if (total === 0) return;

    const segments = [
      { value: high, color: '#EF4444' },
      { value: moderate, color: '#F59E0B' },
      { value: normal, color: '#10B981' }
    ].filter((s) => s.value > 0);

    let cumulativeLength = 0;
    segments.forEach((seg) => {
      const segLength = (seg.value / total) * DONUT_CIRCUMFERENCE;
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', '90');
      circle.setAttribute('cy', '90');
      circle.setAttribute('r', String(DONUT_RADIUS));
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke', seg.color);
      circle.setAttribute('stroke-width', '20');
      circle.setAttribute('stroke-dasharray', `${segLength} ${DONUT_CIRCUMFERENCE}`);
      circle.setAttribute('stroke-dashoffset', String(-cumulativeLength));
      dom.donutSegments.appendChild(circle);
      cumulativeLength += segLength;
    });
  }

  function renderConditionSvgChart(records) {
    const counts = new Map();
    records.forEach((r) => {
      const flags = Array.isArray(r.condition_flags) ? r.condition_flags : [];
      flags.forEach((flag) => {
        counts.set(flag, (counts.get(flag) || 0) + 1);
      });
    });

    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    if (sorted.length === 0) {
      dom.conditionSvgChart.innerHTML = `
        <svg class="condition-svg" viewBox="0 0 360 150" role="img" aria-label="No condition alerts">
          <rect x="8" y="14" width="344" height="122" rx="12" fill="#F8FAFC" stroke="#E2E8F0" stroke-dasharray="4 4"/>
          <text x="180" y="72" text-anchor="middle" fill="#64748B" font-size="13" font-weight="600">No abnormal screening alerts yet</text>
          <text x="180" y="94" text-anchor="middle" fill="#94A3B8" font-size="11.5">Load Demo Data or screen patients to view flags</text>
        </svg>
      `;
      return;
    }

    const maxVal = Math.max(...sorted.map((item) => item[1]), 1);
    const barStartX = 168;
    const barMaxW = 148;
    const rowH = 30;
    const svgH = Math.max(155, sorted.length * rowH + 14);

    const highRiskFlags = new Set([
      'Hypoxia Risk',
      'Malaria RDT+',
      'Dengue RDT+',
      'Severe Anemia',
      'Hypertensive Crisis',
      'Hypotension Risk',
      'Hyperglycemia Alert',
      'Hypoglycemia Alert',
      'Maternal Hypertension',
      'Maternal Danger Sign',
      'High Fever',
      'Tachypnea'
    ]);

    const rowsSvg = sorted
      .map(([label, val], idx) => {
        const y = 12 + idx * rowH;
        const w = Math.max(12, Math.round((val / maxVal) * barMaxW));
        const fill = highRiskFlags.has(label) ? '#EF4444' : '#0D9488';
        return `
          <text x="4" y="${y + 15}" fill="#334155" font-size="11.5" font-weight="600">${escapeHtml(label)}</text>
          <rect x="${barStartX}" y="${y + 4}" width="${barMaxW}" height="14" rx="7" fill="#F1F5F9" />
          <rect x="${barStartX}" y="${y + 4}" width="${w}" height="14" rx="7" fill="${fill}" />
          <text x="${barStartX + barMaxW + 12}" y="${y + 15}" fill="#0F172A" font-size="12" font-weight="700">${val}</text>
        `;
      })
      .join('');

    dom.conditionSvgChart.innerHTML = `
      <svg class="condition-svg" viewBox="0 0 344 ${svgH}" role="img" aria-label="Detected screening alerts bar chart">
        ${rowsSvg}
      </svg>
    `;
  }

  function renderDashboard() {
    const records = state.allRecords;
    const total = records.length;
    const highRecords = records.filter((r) => r.triage_level === 'HIGH PRIORITY');
    const highCount = highRecords.length;
    const moderateCount = records.filter((r) => r.triage_level === 'MODERATE').length;
    const normalCount = records.filter((r) => r.triage_level === 'NORMAL').length;
    const syncedCount = records.filter((r) => r.sync_status === 'synced').length;
    const pendingCount = records.filter((r) => r.sync_status === 'pending').length;

    const unreviewedHigh = highRecords.filter(
      (r) => !r.review_status || r.review_status === 'Pending Review'
    ).length;
    const reviewedCount = records.filter(
      (r) => r.review_status === 'Reviewed' || r.review_status === 'Referred to CHC'
    ).length;

    dom.kpiTotal.textContent = String(total);
    dom.kpiHigh.textContent = String(highCount);
    dom.kpiSynced.textContent = String(syncedCount);
    dom.kpiPending.textContent = String(pendingCount);

    dom.kpiHighCard.classList.toggle('has-alerts', highCount > 0);
    dom.navHighPriorityPill.textContent = String(highCount);
    dom.navHighPriorityPill.classList.toggle('hidden', highCount === 0);

    if (unreviewedHigh > 0) {
      dom.urgentBannerText.textContent = `${unreviewedHigh} High-Priority ${unreviewedHigh === 1 ? 'patient' : 'patients'} awaiting PHC Doctor review`;
      dom.urgentReviewBanner.classList.remove('hidden');
    } else {
      dom.urgentReviewBanner.classList.add('hidden');
    }

    dom.dashLastSynced.textContent = state.lastSyncedAt
      ? formatTimestamp(state.lastSyncedAt)
      : syncedCount > 0
        ? 'Synced'
        : 'Pending first sync';

    dom.dashReviewedCount.textContent = `${reviewedCount} / ${total}`;
    const highShare = total > 0 ? Math.round((highCount / total) * 100) : 0;
    dom.dashHighShare.textContent = `${highShare}%`;

    dom.countAll.textContent = String(total);
    dom.countHigh.textContent = String(highCount);
    dom.countModerate.textContent = String(moderateCount);
    dom.countNormal.textContent = String(normalCount);

    renderDonutChart(highCount, moderateCount, normalCount);
    renderConditionSvgChart(records);

    const q = state.searchQuery.trim().toLowerCase();
    const filtered = records.filter((r) => {
      const matchesTier = state.dashFilter === 'ALL' || r.triage_level === state.dashFilter;
      if (!matchesTier) return false;
      if (!q) return true;
      const flagsStr = (Array.isArray(r.condition_flags) ? r.condition_flags : []).join(' ').toLowerCase();
      return (
        (r.patient_name || '').toLowerCase().includes(q) ||
        (r.village || '').toLowerCase().includes(q) ||
        flagsStr.includes(q)
      );
    });

    if (filtered.length === 0) {
      dom.dashboardTableBody.innerHTML = '';
      dom.dashboardEmptyState.classList.remove('hidden');
      return;
    }

    dom.dashboardEmptyState.classList.add('hidden');
    dom.dashboardTableBody.innerHTML = filtered
      .map((rec) => {
        const isHighTemp = Number(rec.temperature) >= 101;
        const isLowSpo2 = Number(rec.spo2) < 94;
        const bpObj = parseBp(rec.bp);
        const isHighBp = bpObj && (bpObj.sys >= 140 || bpObj.dia >= 90 || bpObj.sys < 90);
        const isCritHb = rec.hemoglobin != null && rec.hemoglobin < 7.0;
        const isModHb = rec.hemoglobin != null && rec.hemoglobin >= 7.0 && rec.hemoglobin < 11.0;
        const isCritSugar = rec.blood_glucose != null && (rec.blood_glucose >= 300 || rec.blood_glucose < 60);

        const flags = Array.isArray(rec.condition_flags) ? rec.condition_flags : [];
        const symptoms = Array.isArray(rec.symptoms) ? rec.symptoms : [];
        const combinedTags = [
          ...flags.map((f) => `<span class="symptom-mini-tag flag">${escapeHtml(f)}</span>`),
          ...symptoms.slice(0, 3).map((s) => `<span class="symptom-mini-tag">${escapeHtml(s)}</span>`)
        ];

        const rapidChips = [];
        if (rec.pulse_rate != null) rapidChips.push(`<span class="vital-mini">HR ${escapeHtml(rec.pulse_rate)}</span>`);
        if (rec.blood_glucose != null) rapidChips.push(`<span class="vital-mini ${isCritSugar ? 'flagged' : ''}">Glu ${escapeHtml(rec.blood_glucose)}</span>`);
        if (rec.hemoglobin != null) rapidChips.push(`<span class="vital-mini ${isCritHb ? 'flagged' : isModHb ? 'warn' : ''}">Hb ${escapeHtml(rec.hemoglobin)}</span>`);
        if (rec.malaria_rdt === 'Positive') rapidChips.push('<span class="vital-mini flagged">Malaria+</span>');
        if (rec.dengue_rdt === 'Positive') rapidChips.push('<span class="vital-mini flagged">Dengue+</span>');

        return `
          <tr class="${rec.triage_level === 'HIGH PRIORITY' ? 'row-high' : ''}" data-record-id="${escapeHtml(rec.record_id)}">
            <td>
              <div class="table-patient-name">
                <span>${escapeHtml(rec.patient_name)}</span>
                ${rec.is_pregnant ? '<span class="badge badge-anc">ANC</span>' : ''}
              </div>
              <div class="table-patient-meta">${escapeHtml(rec.age)} yrs • ${escapeHtml(rec.gender)}</div>
            </td>
            <td>
              <div>${escapeHtml(rec.village)}</div>
              <div class="table-patient-meta tabular-nums">${escapeHtml(formatTimestamp(rec.created_at))}</div>
            </td>
            <td>
              <div class="vitals-cell tabular-nums">
                <span class="vital-mini ${isHighTemp ? 'flagged' : ''}">${escapeHtml(rec.temperature)}°F</span>
                <span class="vital-mini ${isLowSpo2 ? 'flagged' : ''}">SpO2 ${escapeHtml(rec.spo2)}%</span>
                <span class="vital-mini ${isHighBp ? 'warn' : ''}">BP ${escapeHtml(rec.bp)}</span>
                ${rapidChips.join('')}
              </div>
            </td>
            <td>
              <div class="symptom-mini-list">${combinedTags.length ? combinedTags.join('') : '<span class="table-patient-meta">Routine screen</span>'}</div>
            </td>
            <td>
              ${renderTriageBadgeHtml(rec.triage_level)}
              <div class="triage-reason-sub">${escapeHtml(rec.triage_reason || '')}</div>
            </td>
            <td>
              <div class="stack-badges">
                ${renderReviewBadgeHtml(rec.review_status)}
                ${renderSyncBadgeHtml(rec.sync_status)}
              </div>
            </td>
            <td>
              <button type="button" class="btn btn-ghost btn-sm inspect-row-btn" data-record-id="${escapeHtml(rec.record_id)}">Inspect</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderAllViews() {
    updateNetworkAndVoiceUI();
    renderRecentQueue();
    renderDashboard();
  }

  // ==================== PATIENT DETAIL & PHC REVIEW DRAWER ====================
  function openPatientDrawer(recordId) {
    const rec = state.allRecords.find((r) => r.record_id === recordId);
    if (!rec) return;

    state.activeDrawerRecordId = recordId;
    state.drawerReviewStatus = rec.review_status || 'Pending Review';

    dom.drawerPatientName.textContent = rec.patient_name;
    dom.drawerPatientMeta.textContent = `${rec.age} yrs • ${rec.gender}${rec.is_pregnant ? ' • Pregnant (ANC)' : ''} • ${rec.village} • ${formatTimestamp(rec.created_at)}`;

    const bpObj = parseBp(rec.bp);
    const flags = Array.isArray(rec.condition_flags) ? rec.condition_flags : [];
    const symptoms = Array.isArray(rec.symptoms) ? rec.symptoms : [];

    dom.drawerBodyContent.innerHTML = `
      <div class="triage-banner ${rec.triage_level === 'HIGH PRIORITY' ? 'high' : rec.triage_level === 'MODERATE' ? 'moderate' : 'normal'}">
        <div class="triage-banner-top">
          <span class="triage-pulse-icon"></span>
          <span class="triage-level-text">${escapeHtml(rec.triage_level)}</span>
        </div>
        <p class="triage-reason-text">${escapeHtml(rec.triage_reason || 'All screened vitals within range')}</p>
        ${flags.length ? `<div class="live-flags-row">${flags.map((f) => `<span class="flag-chip">${escapeHtml(f)}</span>`).join('')}</div>` : ''}
        <p class="triage-guidance-text">${escapeHtml(rec.recommended_action || 'Follow standard PHC triage protocol.')}</p>
      </div>

      <div>
        <h3 class="drawer-section-title">Vitals &amp; Rural Screening Tests</h3>
        <div class="drawer-grid tabular-nums">
          <div class="drawer-metric ${Number(rec.temperature) >= 101 ? 'flagged' : ''}">
            <div class="drawer-metric-label">Temperature</div>
            <div class="drawer-metric-val">${escapeHtml(rec.temperature)} °F</div>
          </div>
          <div class="drawer-metric ${Number(rec.spo2) < 94 ? 'flagged' : ''}">
            <div class="drawer-metric-label">SpO2</div>
            <div class="drawer-metric-val">${escapeHtml(rec.spo2)} %</div>
          </div>
          <div class="drawer-metric ${bpObj && (bpObj.sys >= 180 || bpObj.sys < 90) ? 'flagged' : ''}">
            <div class="drawer-metric-label">Blood Pressure</div>
            <div class="drawer-metric-val">${escapeHtml(rec.bp)}</div>
          </div>
          <div class="drawer-metric ${rec.pulse_rate != null && (rec.pulse_rate >= 120 || rec.pulse_rate <= 45) ? 'flagged' : ''}">
            <div class="drawer-metric-label">Pulse Rate</div>
            <div class="drawer-metric-val">${rec.pulse_rate != null ? escapeHtml(rec.pulse_rate) + ' bpm' : 'Not recorded'}</div>
          </div>
          <div class="drawer-metric ${rec.resp_rate != null && rec.resp_rate >= 28 ? 'flagged' : ''}">
            <div class="drawer-metric-label">Resp Rate</div>
            <div class="drawer-metric-val">${rec.resp_rate != null ? escapeHtml(rec.resp_rate) + ' /min' : 'Not recorded'}</div>
          </div>
          <div class="drawer-metric ${rec.blood_glucose != null && (rec.blood_glucose >= 300 || rec.blood_glucose < 60) ? 'flagged' : ''}">
            <div class="drawer-metric-label">Glucose (${escapeHtml(rec.glucose_type || 'RBS')})</div>
            <div class="drawer-metric-val">${rec.blood_glucose != null ? escapeHtml(rec.blood_glucose) + ' mg/dL' : 'Not tested'}</div>
          </div>
          <div class="drawer-metric ${rec.hemoglobin != null && rec.hemoglobin < 7 ? 'flagged' : ''}">
            <div class="drawer-metric-label">Hemoglobin (Hb)</div>
            <div class="drawer-metric-val">${rec.hemoglobin != null ? escapeHtml(rec.hemoglobin) + ' g/dL' : 'Not tested'}${rec.pallor ? ' (Pallor)' : ''}</div>
          </div>
          <div class="drawer-metric ${rec.malaria_rdt === 'Positive' ? 'flagged' : ''}">
            <div class="drawer-metric-label">Malaria RDT</div>
            <div class="drawer-metric-val">${escapeHtml(rec.malaria_rdt || 'Not Done')}</div>
          </div>
          <div class="drawer-metric ${rec.dengue_rdt === 'Positive' ? 'flagged' : ''}">
            <div class="drawer-metric-label">Dengue RDT</div>
            <div class="drawer-metric-val">${escapeHtml(rec.dengue_rdt || 'Not Done')}</div>
          </div>
        </div>
      </div>

      <div>
        <h3 class="drawer-section-title">Observed Symptoms</h3>
        <div class="symptom-mini-list">
          ${symptoms.length ? symptoms.map((s) => `<span class="symptom-mini-tag">${escapeHtml(s)}</span>`).join('') : '<span class="table-patient-meta">No symptoms reported</span>'}
        </div>
      </div>

      <div>
        <h3 class="drawer-section-title">PHC Medical Officer Review</h3>
        <div class="review-status-pills" id="drawerReviewPills">
          <button type="button" class="review-pill ${state.drawerReviewStatus === 'Pending Review' ? 'active' : ''}" data-status="Pending Review">Pending Review</button>
          <button type="button" class="review-pill ${state.drawerReviewStatus === 'Reviewed' ? 'active' : ''}" data-status="Reviewed">Reviewed</button>
          <button type="button" class="review-pill ${state.drawerReviewStatus === 'Referred to CHC' ? 'active' : ''}" data-status="Referred to CHC">Referred to CHC</button>
        </div>
        <textarea id="drawerPhcNote" class="drawer-textarea" placeholder="Add PHC clinical note, confirmatory test order, or referral instruction...">${escapeHtml(rec.phc_note || '')}</textarea>
        <p class="field-hint">UUID: ${escapeHtml(rec.record_id)} • Sync: ${escapeHtml(rec.sync_status)}</p>
      </div>

      <div class="triage-disclaimer compact" role="note">
        <span>Preliminary Screening Triage — Not a Medical Diagnosis</span>
      </div>
    `;

    dom.drawerBodyContent.querySelectorAll('.review-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.drawerReviewStatus = btn.dataset.status;
        dom.drawerBodyContent.querySelectorAll('.review-pill').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    dom.patientDrawerBackdrop.classList.remove('hidden');
    dom.patientDrawer.classList.remove('hidden');
  }

  function closePatientDrawer() {
    state.activeDrawerRecordId = null;
    dom.patientDrawerBackdrop.classList.add('hidden');
    dom.patientDrawer.classList.add('hidden');
  }

  async function savePatientReview() {
    const id = state.activeDrawerRecordId;
    if (!id) return;
    const noteEl = document.getElementById('drawerPhcNote');
    const phcNote = noteEl ? noteEl.value.trim() : '';
    const status = state.drawerReviewStatus;

    const rec = state.allRecords.find((r) => r.record_id === id);
    const isSyncedRecord = Boolean(rec && rec.sync_status === 'synced');
    let savedRemotely = false;

    await window.SwasthDB.updateRecordReview(id, status, phcNote, {
      reviewPending: isSyncedRecord
    });

    if (isSyncedRecord && isEffectivelyOnline()) {
      try {
        const resp = await apiFetch(`/api/records/${encodeURIComponent(id)}/review`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ review_status: status, phc_note: phcNote })
        });
        if (!resp.ok) throw new Error('Patch failed');
        await window.SwasthDB.updateRecordReview(id, status, phcNote, { reviewPending: false });
        state.backendReachable = true;
        savedRemotely = true;
      } catch (_) {
        state.backendReachable = false;
      }
    }

    await refreshAllData({ fetchBackend: false });
    closePatientDrawer();
    if (isSyncedRecord && !savedRemotely) {
      showToast(`Saved PHC review locally (${status}) — will auto-sync on reconnect.`, 'warning');
    } else {
      showToast(`PHC review updated: ${status}`, 'success');
    }
  }

  // ==================== DEMO DATA, CSV EXPORT & RESET ====================
  async function loadDemoData() {
    const now = Date.now();
    const demoCases = [
      {
        record_id: 'demo-sv-001',
        patient_name: 'Ramesh Kumar',
        age: 58,
        gender: 'Male',
        village: 'Rampur',
        temperature: 102.6,
        spo2: 89,
        bp: '148/94',
        pulse_rate: 116,
        resp_rate: 28,
        blood_glucose: 132,
        glucose_type: 'Random (RBS)',
        hemoglobin: 11.8,
        pallor: false,
        malaria_rdt: 'Positive',
        dengue_rdt: 'Negative',
        is_pregnant: false,
        symptoms: ['Fever', 'Breathlessness']
      },
      {
        record_id: 'demo-sv-002',
        patient_name: 'Anita Devi',
        age: 26,
        gender: 'Female',
        village: 'Sundarpur',
        temperature: 98.8,
        spo2: 97,
        bp: '146/94',
        pulse_rate: 102,
        resp_rate: 20,
        blood_glucose: 96,
        glucose_type: 'Random (RBS)',
        hemoglobin: 6.5,
        pallor: true,
        malaria_rdt: 'Negative',
        dengue_rdt: 'Not Done',
        is_pregnant: true,
        symptoms: ['Severe Fatigue', 'Pedal Edema (Swelling)']
      },
      {
        record_id: 'demo-sv-003',
        patient_name: 'Mahesh Yadav',
        age: 64,
        gender: 'Male',
        village: 'Nayagaon - Ward 4',
        temperature: 99.1,
        spo2: 96,
        bp: '184/110',
        pulse_rate: 106,
        resp_rate: 20,
        blood_glucose: 342,
        glucose_type: 'Random (RBS)',
        hemoglobin: 13.0,
        pallor: false,
        malaria_rdt: 'Not Done',
        dengue_rdt: 'Not Done',
        is_pregnant: false,
        symptoms: ['Dizziness']
      },
      {
        record_id: 'demo-sv-004',
        patient_name: 'Sunita Kumari',
        age: 34,
        gender: 'Female',
        village: 'Madhopur',
        temperature: 100.2,
        spo2: 96,
        bp: '118/76',
        pulse_rate: 88,
        resp_rate: 21,
        blood_glucose: 114,
        glucose_type: 'Random (RBS)',
        hemoglobin: 9.6,
        pallor: true,
        malaria_rdt: 'Negative',
        dengue_rdt: 'Negative',
        is_pregnant: false,
        symptoms: ['Persistent Cough', 'Severe Fatigue']
      },
      {
        record_id: 'demo-sv-005',
        patient_name: 'Kavita Sharma',
        age: 24,
        gender: 'Female',
        village: 'Pipra Kalan',
        temperature: 98.4,
        spo2: 99,
        bp: '116/74',
        pulse_rate: 74,
        resp_rate: 16,
        blood_glucose: 108,
        glucose_type: 'Random (RBS)',
        hemoglobin: 12.6,
        pallor: false,
        malaria_rdt: 'Negative',
        dengue_rdt: 'Negative',
        is_pregnant: false,
        symptoms: []
      }
    ].map((item, idx) => {
      const triage = evaluateTriage(item);
      return {
        ...item,
        triage_level: triage.level,
        triage_reason: triage.reason,
        condition_flags: triage.flags,
        recommended_action: triage.action,
        review_status: 'Pending Review',
        phc_note: '',
        created_at: new Date(now - (5 - idx) * 8 * 60 * 1000).toISOString(),
        synced_at: null,
        sync_status: 'pending'
      };
    });

    for (const rec of demoCases) {
      await window.SwasthDB.saveRecord(rec);
    }

    await refreshAllData({ fetchBackend: false });

    if (isEffectivelyOnline()) {
      await syncPendingRecords({ auto: false, silent: true });
      const stillPending = state.allRecords.some((r) => r.sync_status === 'pending');
      if (!stillPending && state.backendReachable === true) {
        showToast('Loaded & synced 5 multi-test rural screening cases!', 'success');
      } else {
        showToast('Loaded 5 demo cases into IndexedDB (PHC server offline — auto-retry active).', 'warning');
      }
    } else {
      showToast('Loaded 5 demo cases into IndexedDB (Offline Queue).', 'warning');
    }
  }

  function csvEscape(val) {
    const str = String(val ?? '');
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportCsvReport() {
    const synced = state.allRecords.filter((r) => r.sync_status === 'synced');
    if (synced.length === 0) {
      showToast('No synced records to export yet. Sync pending records first.', 'warning');
      return;
    }

    const headers = [
      'Record ID',
      'Patient Name',
      'Age',
      'Gender',
      'Pregnant (ANC)',
      'Village / Ward',
      'Temperature (F)',
      'SpO2 (%)',
      'Blood Pressure',
      'Pulse (bpm)',
      'Resp Rate (/min)',
      'Blood Glucose (mg/dL)',
      'Glucose Type',
      'Hemoglobin (g/dL)',
      'Pallor',
      'Malaria RDT',
      'Dengue RDT',
      'Symptoms',
      'Condition Flags',
      'Preliminary Triage Level',
      'Triage Trigger Reason',
      'Recommended Action',
      'PHC Review Status',
      'PHC Note',
      'Screened At',
      'Synced At'
    ];

    const rows = synced.map((r) => [
      r.record_id,
      r.patient_name,
      r.age,
      r.gender,
      r.is_pregnant ? 'Yes' : 'No',
      r.village,
      r.temperature,
      r.spo2,
      r.bp,
      r.pulse_rate ?? '',
      r.resp_rate ?? '',
      r.blood_glucose ?? '',
      r.glucose_type || '',
      r.hemoglobin ?? '',
      r.pallor ? 'Yes' : 'No',
      r.malaria_rdt || 'Not Done',
      r.dengue_rdt || 'Not Done',
      Array.isArray(r.symptoms) ? r.symptoms.join('; ') : '',
      Array.isArray(r.condition_flags) ? r.condition_flags.join('; ') : '',
      r.triage_level,
      r.triage_reason,
      r.recommended_action || '',
      r.review_status || 'Pending Review',
      r.phc_note || '',
      r.created_at,
      r.synced_at || ''
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map(csvEscape).join(','))
        .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `swasth-vani-phc-report-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showToast(`Exported ${synced.length} synced records to CSV.`, 'success');
  }

  async function resetDemoData() {
    if (!isEffectivelyOnline()) {
      showToast('Turn off Offline Mode first so both PHC server and local storage reset cleanly.', 'warning');
      return;
    }

    const confirmed = window.confirm(
      'Reset all screening records from the PHC SQLite database and local browser queue?'
    );
    if (!confirmed) return;

    try {
      const resp = await apiFetch('/api/records/reset', { method: 'DELETE' });
      if (!resp.ok) throw new Error(`Reset failed (${resp.status})`);
      await window.SwasthDB.clearAllRecords();
      state.lastSyncedAt = null;
      await refreshAllData({ fetchBackend: true });
      showToast('All demo data cleared cleanly.', 'info');
    } catch (_) {
      showToast('Could not reach FastAPI backend to reset server records.', 'error');
    }
  }

  // ==================== TAB SWITCHING & EVENTS ====================
  function switchTab(tabName) {
    state.activeTab = tabName;
    const isScreening = tabName === 'screening';

    dom.tabScreeningBtn.classList.toggle('active', isScreening);
    dom.tabScreeningBtn.setAttribute('aria-selected', String(isScreening));
    dom.tabDashboardBtn.classList.toggle('active', !isScreening);
    dom.tabDashboardBtn.setAttribute('aria-selected', String(!isScreening));

    dom.panelScreening.classList.toggle('active', isScreening);
    dom.panelScreening.hidden = !isScreening;
    dom.panelDashboard.classList.toggle('active', !isScreening);
    dom.panelDashboard.hidden = isScreening;

    if (!isScreening) {
      refreshAllData({ fetchBackend: true });
    }
  }

  function bindEvents() {
    dom.tabScreeningBtn.addEventListener('click', () => switchTab('screening'));
    dom.tabDashboardBtn.addEventListener('click', () => switchTab('dashboard'));

    dom.langEnBtn.addEventListener('click', () => {
      state.lang = 'en';
      applyLanguage();
    });
    dom.langHiBtn.addEventListener('click', () => {
      state.lang = 'hi';
      applyLanguage();
    });

    dom.simulateOfflineToggle.addEventListener('change', async (e) => {
      state.simulateOffline = e.target.checked;
      state.realOnline = navigator.onLine;
      updateNetworkAndVoiceUI();
      if (state.simulateOffline) {
        showToast('Offline Mode Simulated — screenings will queue in IndexedDB.', 'warning');
      } else if (isEffectivelyOnline()) {
        await syncPendingRecords({ auto: true, silent: false });
      }
    });

    window.addEventListener('online', async () => {
      state.realOnline = true;
      updateNetworkAndVoiceUI();
      if (isEffectivelyOnline()) {
        await syncPendingRecords({ auto: true, silent: false });
      }
    });

    window.addEventListener('offline', () => {
      state.realOnline = false;
      updateNetworkAndVoiceUI();
      showToast('Internet connection lost — switched to Offline Queue.', 'warning');
    });

    window.addEventListener('focus', () => {
      checkHealthAndAutoSync();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkHealthAndAutoSync();
      }
    });

    dom.syncNowBtn.addEventListener('click', () => syncPendingRecords({ auto: false, silent: false }));

    dom.networkStatusPill.addEventListener('click', () => {
      if (!isEffectivelyOnline() || state.backendReachable === true) return;
      const entered = window.prompt(
        'Enter your live PHC FastAPI Server URL (leave blank to reset to default):',
        resolvedApiBase
      );
      if (entered === null) return;
      const clean = normalizeApiBase(entered);
      safeStorageSet('swasth_api_base', clean);
      resolvedApiBase = clean || detectInitialApiBase();
      checkHealthAndAutoSync();
    });

    // Presets
    document.querySelectorAll('.preset-pill').forEach((btn) => {
      btn.addEventListener('click', () => applyQuickPreset(btn.dataset.preset));
    });

    // Gender pills
    document.querySelectorAll('.gender-pill').forEach((btn) => {
      btn.addEventListener('click', () => setGenderSelection(btn.dataset.gender));
    });

    // Glucose type pills
    dom.gTypeRbsBtn.addEventListener('click', () => setGlucoseType('Random (RBS)'));
    dom.gTypeFbsBtn.addEventListener('click', () => setGlucoseType('Fasting (FBS)'));

    // Rapid Diagnostic Kit pills
    document.querySelectorAll('.rdt-pills .rdt-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.closest('.rdt-pills').dataset.rdt;
        setRdtSelection(kind, btn.dataset.val);
      });
    });

    // Symptom chips
    dom.symptomChipsContainer.querySelectorAll('.symptom-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const key = chip.dataset.symptom;
        if (state.selectedSymptoms.has(key)) {
          state.selectedSymptoms.delete(key);
          chip.classList.remove('active');
          chip.setAttribute('aria-pressed', 'false');
        } else {
          state.selectedSymptoms.add(key);
          chip.classList.add('active');
          chip.setAttribute('aria-pressed', 'true');
        }
        updateLiveTriagePreview();
      });
    });

    // Live triage updates across all vitals and rapid test inputs
    [
      dom.vitalTemp,
      dom.vitalSpo2,
      dom.vitalBp,
      dom.vitalPulse,
      dom.testRespRate,
      dom.testGlucose,
      dom.testHb
    ].forEach((el) => {
      el.addEventListener('input', updateLiveTriagePreview);
    });
    dom.testPallor.addEventListener('change', updateLiveTriagePreview);
    dom.testPregnant.addEventListener('change', updateLiveTriagePreview);

    // Voice dictation for Patient Name & Village
    dom.voiceMicBtn.addEventListener('click', () => toggleVoiceDictation(dom.patientName, dom.voiceMicBtn));
    dom.voiceVillageBtn.addEventListener('click', () => toggleVoiceDictation(dom.patientVillage, dom.voiceVillageBtn));

    // Form submit & clear
    dom.screeningForm.addEventListener('submit', handleFormSubmit);
    dom.clearFormBtn.addEventListener('click', resetScreeningForm);

    // Recent Queue click -> inspect in drawer
    dom.recentQueueList.addEventListener('click', (e) => {
      const card = e.target.closest('.queue-item[data-record-id]');
      if (card) openPatientDrawer(card.dataset.recordId);
    });

    // Dashboard actions
    dom.loadDemoBtn.addEventListener('click', loadDemoData);
    dom.emptyLoadDemoBtn.addEventListener('click', loadDemoData);
    dom.exportCsvBtn.addEventListener('click', exportCsvReport);
    dom.resetDemoBtn.addEventListener('click', resetDemoData);

    dom.urgentFilterBtn.addEventListener('click', () => {
      state.dashFilter = 'HIGH PRIORITY';
      document.querySelectorAll('.filter-pill').forEach((p) => {
        p.classList.toggle('active', p.dataset.filter === 'HIGH PRIORITY');
      });
      renderDashboard();
    });

    document.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.dashFilter = pill.dataset.filter;
        document.querySelectorAll('.filter-pill').forEach((p) => {
          p.classList.toggle('active', p === pill);
        });
        renderDashboard();
      });
    });

    dom.dashboardSearch.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderDashboard();
    });

    // Table row or Inspect button click -> open drawer
    dom.dashboardTableBody.addEventListener('click', (e) => {
      const btn = e.target.closest('.inspect-row-btn');
      const row = e.target.closest('tr[data-record-id]');
      const id = btn ? btn.dataset.recordId : row ? row.dataset.recordId : null;
      if (id) openPatientDrawer(id);
    });

    // Drawer controls
    dom.closeDrawerBtn.addEventListener('click', closePatientDrawer);
    dom.patientDrawerBackdrop.addEventListener('click', closePatientDrawer);
    dom.saveReviewBtn.addEventListener('click', savePatientReview);
    dom.printSlipBtn.addEventListener('click', () => window.print());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.patientDrawer.classList.contains('hidden')) {
        closePatientDrawer();
      }
    });
  }

  async function registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      try {
        const reg = await navigator.serviceWorker.register('./sw.js');
        state.swRegistration = reg;
        navigator.serviceWorker.addEventListener('message', (event) => {
          if (event.data && event.data.type === 'SW_SYNC_TRIGGER' && isEffectivelyOnline()) {
            syncPendingRecords({ auto: true, silent: false });
          }
        });
      } catch (err) {
        console.warn('Service Worker registration failed:', err);
      }
    }
  }

  async function init() {
    cacheDom();
    bindEvents();
    applyLanguage();
    await registerServiceWorker();
    await refreshAllData({ fetchBackend: true });
    startAutoSyncWatchdog();

    if (isEffectivelyOnline()) {
      const pending = state.allRecords.filter(
        (r) => r.sync_status === 'pending' || r.review_pending === true
      );
      if (pending.length > 0) {
        await syncPendingRecords({ auto: true, silent: false });
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
