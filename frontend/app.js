/**
 * Swasth-Vani Application Logic (app.js)
 * Offline-First PWA controller: Bilingual UI, Web Speech API, Rule-Based Triage,
 * IndexedDB queuing, Idempotent FastAPI Sync, and Offline SVG Dashboard.
 */

(function () {
  'use strict';

  const API_HOST = window.location.hostname || '127.0.0.1';
  const API_PROTOCOL = window.location.protocol === 'https:' ? 'https:' : 'http:';
  const API_BASE = window.location.protocol.startsWith('http')
    ? `${API_PROTOCOL}//${API_HOST}:8000`
    : 'http://127.0.0.1:8000';

  const DONUT_RADIUS = 68;
  const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

  const SYMPTOM_META = [
    { key: 'Fever', en: 'Fever', hi: 'बुखार', highRisk: false },
    { key: 'Persistent Cough', en: 'Persistent Cough', hi: 'लगातार खांसी', highRisk: false },
    { key: 'Breathlessness', en: 'Breathlessness', hi: 'सांस फूलना', highRisk: true },
    { key: 'Chest Pain', en: 'Chest Pain', hi: 'सीने में दर्द', highRisk: true },
    { key: 'Severe Fatigue', en: 'Severe Fatigue', hi: 'अत्यधिक थकान', highRisk: false },
    { key: 'Dizziness', en: 'Dizziness', hi: 'चक्कर आना', highRisk: false }
  ];

  const I18N = {
    en: {
      brandSubtitle: 'Offline-First Rural Healthcare Screening Assistant',
      onlineStatus: 'Online • Auto-Sync Active',
      offlineStatus: 'Offline Mode • Local Queue',
      pendingWord: 'Pending',
      syncNow: 'Sync Now',
      syncing: 'Syncing...',
      simOffline: 'Simulate Offline',
      tabScreening: 'Field Worker Screening',
      tabDashboard: 'PHC Doctor Triage Dashboard',
      formTitle: 'Patient Screening Intake',
      formSubtitle: 'Fast offline-ready field entry for ASHA & ANM health workers',
      clearBtn: 'Clear',
      patientDetailsHeading: 'Patient Details',
      requiredHint: '* Required fields',
      labelPatientName: 'Patient Name *',
      placeholderName: 'e.g., Ramesh Kumar',
      voiceReadyHint: 'Tap mic to dictate patient name (requires online voice support)',
      voiceOfflineHint: 'Voice input unavailable offline — type name manually',
      voiceUnsupportedHint: 'Voice input not supported in this browser — type manually',
      voiceListeningHint: 'Listening... Speak patient name clearly',
      labelAge: 'Age (Years) *',
      placeholderAge: 'e.g., 45',
      labelGender: 'Gender *',
      genderMale: 'Male',
      genderFemale: 'Female',
      genderOther: 'Other',
      labelVillage: 'Village / Ward *',
      placeholderVillage: 'e.g., Rampur, Ward 4',
      vitalsHeading: 'Clinical Vitals',
      vitalsRefHint: 'Normal: 98.6°F • SpO2 ≥95% • 120/80',
      labelTemp: 'Temperature (°F) *',
      labelSpo2: 'SpO2 (%) *',
      labelBp: 'Blood Pressure *',
      tempRangeHint: 'High ≥ 101°F',
      spo2RangeHint: 'High < 94%',
      bpRangeHint: 'e.g. 120/80',
      symptomsHeading: 'Observed Symptoms',
      symptomsHint: 'Tap all that apply',
      submitBtn: 'Save Screening Record',
      triagePreviewTitle: 'Live Rule-Based Triage Preview',
      ruleEngineTag: 'Rule-Based',
      triageAwaiting: 'Enter vitals or tap symptoms to evaluate screening priority.',
      triageHighLabel: 'HIGH PRIORITY',
      triageModerateLabel: 'MODERATE',
      triageNormalLabel: 'NORMAL',
      ruleHighHtml: '<strong>High Priority:</strong> Temp ≥ 101°F, SpO2 &lt; 94%, Chest Pain, or Breathlessness',
      ruleModerateHtml: '<strong>Moderate:</strong> Temp 99.5–100.9°F or Persistent Cough + Severe Fatigue',
      ruleNormalHtml: '<strong>Normal:</strong> All screened vitals within standard range',
      disclaimer: 'Preliminary Screening Triage — Not a Medical Diagnosis',
      localQueueTitle: 'Recent Local Queue',
      localQueueSubtitle: 'Stored safely in browser IndexedDB',
      queueEmpty: 'No local screenings recorded yet. Fill out the form to queue or sync a patient.',
      statusPending: 'Pending Sync',
      statusSynced: '✓ Synced'
    },
    hi: {
      brandSubtitle: 'ऑफ़लाइन-प्रथम ग्रामीण स्वास्थ्य स्क्रीनिंग सहायक',
      onlineStatus: 'ऑनलाइन • ऑटो-सिंक सक्रिय',
      offlineStatus: 'ऑफ़लाइन मोड • लोकल कतार',
      pendingWord: 'लंबित',
      syncNow: 'अभी सिंक करें',
      syncing: 'सिंक हो रहा है...',
      simOffline: 'ऑफ़लाइन डेमो',
      tabScreening: 'फ़ील्ड वर्कर स्क्रीनिंग',
      tabDashboard: 'PHC डॉक्टर ट्रायेज डैशबोर्ड',
      formTitle: 'रोगी स्क्रीनिंग प्रपत्र',
      formSubtitle: 'आशा और एएनएम कार्यकर्ताओं के लिए तेज़ ऑफ़लाइन-सक्षम प्रविष्टि',
      clearBtn: 'साफ़ करें',
      patientDetailsHeading: 'रोगी का विवरण',
      requiredHint: '* आवश्यक फ़ील्ड',
      labelPatientName: 'रोगी का नाम *',
      placeholderName: 'उदा., रमेश कुमार',
      voiceReadyHint: 'नाम बोलकर लिखने के लिए माइक दबाएं (ऑनलाइन वॉइस आवश्यक)',
      voiceOfflineHint: 'ऑफ़लाइन मोड में वॉइस इनपुट उपलब्ध नहीं है — नाम टाइप करें',
      voiceUnsupportedHint: 'इस ब्राउज़र में वॉइस इनपुट समर्थित नहीं है — नाम टाइप करें',
      voiceListeningHint: 'सुन रहे हैं... कृपया रोगी का नाम स्पष्ट बोलें',
      labelAge: 'आयु (वर्ष) *',
      placeholderAge: 'उदा., 45',
      labelGender: 'लिंग *',
      genderMale: 'पुरुष',
      genderFemale: 'महिला',
      genderOther: 'अन्य',
      labelVillage: 'गाँव / वार्ड *',
      placeholderVillage: 'उदा., रामपुर, वार्ड 4',
      vitalsHeading: 'क्लिनिकल वाइटल्स (जाँच मान)',
      vitalsRefHint: 'सामान्य: 98.6°F • SpO2 ≥95% • 120/80',
      labelTemp: 'तापमान (°F) *',
      labelSpo2: 'SpO2 (%) *',
      labelBp: 'रक्तचाप (BP) *',
      tempRangeHint: 'उच्च ≥ 101°F',
      spo2RangeHint: 'उच्च < 94%',
      bpRangeHint: 'उदा. 120/80',
      symptomsHeading: 'देखे गए लक्षण',
      symptomsHint: 'लागू सभी लक्षण चुनें',
      submitBtn: 'स्क्रीनिंग रिकॉर्ड सहेजें',
      triagePreviewTitle: 'लाइव नियम-आधारित ट्रायेज पूर्वावलोकन',
      ruleEngineTag: 'नियम-आधारित',
      triageAwaiting: 'स्क्रीनिंग प्राथमिकता देखने के लिए वाइटल्स दर्ज करें या लक्षण चुनें।',
      triageHighLabel: 'उच्च प्राथमिकता (HIGH)',
      triageModerateLabel: 'मध्यम (MODERATE)',
      triageNormalLabel: 'सामान्य (NORMAL)',
      ruleHighHtml: '<strong>उच्च प्राथमिकता:</strong> तापमान ≥ 101°F, SpO2 &lt; 94%, सीने में दर्द, या सांस फूलना',
      ruleModerateHtml: '<strong>मध्यम:</strong> तापमान 99.5–100.9°F या लगातार खांसी + अत्यधिक थकान',
      ruleNormalHtml: '<strong>सामान्य:</strong> सभी जाँच मान सामान्य सीमा के भीतर हैं',
      disclaimer: 'प्रारंभिक स्क्रीनिंग ट्रायेज — यह चिकित्सीय निदान नहीं है',
      localQueueTitle: 'हालिया लोकल कतार',
      localQueueSubtitle: 'ब्राउज़र IndexedDB में सुरक्षित रूप से संग्रहीत',
      queueEmpty: 'अभी तक कोई लोकल स्क्रीनिंग दर्ज नहीं हुई है। रिकॉर्ड सहेजने के लिए फ़ॉर्म भरें।',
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
    backendReachable: false,
    lastSyncedAt: null,
    selectedGender: 'Male',
    selectedSymptoms: new Set(),
    allRecords: [],
    dashFilter: 'ALL',
    searchQuery: '',
    speechRecognition: null,
    isListening: false
  };

  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  // Cached DOM references
  const dom = {};

  function cacheDom() {
    const ids = [
      'brandSubtitle', 'networkStatusPill', 'networkStatusText', 'pendingBadge',
      'pendingCountText', 'syncNowBtn', 'syncNowLabel', 'simulateOfflineToggle',
      'simOfflineLabel', 'langEnBtn', 'langHiBtn', 'tabScreeningBtn',
      'tabDashboardBtn', 'tabScreeningLabel', 'tabDashboardLabel', 'navHighPriorityPill',
      'panelScreening', 'panelDashboard', 'screeningForm', 'formTitle', 'formSubtitle',
      'clearFormBtn', 'clearFormLabel', 'patientDetailsHeading', 'requiredHint',
      'labelPatientName', 'patientName', 'voiceMicBtn', 'voiceHint', 'labelAge',
      'patientAge', 'labelGender', 'genderMaleBtn', 'genderFemaleBtn', 'genderOtherBtn',
      'labelVillage', 'patientVillage', 'vitalsHeading', 'vitalsRefHint', 'labelTemp',
      'vitalTemp', 'tempRangeHint', 'labelSpo2', 'vitalSpo2', 'spo2RangeHint',
      'labelBp', 'vitalBp', 'bpRangeHint', 'symptomsHeading', 'symptomsHint',
      'symptomChipsContainer', 'formErrorBanner', 'submitScreeningBtn', 'submitBtnLabel',
      'triagePreviewTitle', 'ruleEngineTag', 'triageBanner', 'triageLevelBadge',
      'triageReasonText', 'ruleHighDesc', 'ruleModerateDesc', 'ruleNormalDesc',
      'triageDisclaimerText', 'localQueueTitle', 'localQueueSubtitle', 'localQueueCount',
      'recentQueueList', 'loadDemoBtn', 'exportCsvBtn', 'resetDemoBtn', 'kpiTotal',
      'kpiTotalMeta', 'kpiHigh', 'kpiHighCard', 'kpiHighMeta', 'kpiSynced', 'kpiPending',
      'kpiPendingCard', 'kpiPendingMeta', 'donutSegments', 'donutTotalNum',
      'legendHighVal', 'legendModerateVal', 'legendNormalVal', 'barHigh', 'barModerate',
      'barNormal', 'dashApiStatus', 'dashLastSynced', 'dashHighShare', 'dashboardSearch',
      'dashboardTableBody', 'dashboardEmptyState', 'emptyLoadDemoBtn',
      'countAll', 'countHigh', 'countModerate', 'countNormal', 'toastContainer'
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
    return d.toLocaleString(state.lang === 'hi' ? 'en-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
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

  // ==================== RULE-BASED TRIAGE ENGINE ====================
  function evaluateTriage({ temperature, spo2, symptoms }) {
    const symptomList = Array.isArray(symptoms) ? symptoms : Array.from(symptoms || []);
    const hasTemp = typeof temperature === 'number' && !Number.isNaN(temperature);
    const hasSpo2 = typeof spo2 === 'number' && !Number.isNaN(spo2);

    const highReasons = [];
    if (hasTemp && temperature >= 101.0) {
      highReasons.push(`Temp ${temperature.toFixed(1)}°F (>= 101°F)`);
    }
    if (hasSpo2 && spo2 < 94) {
      highReasons.push(`SpO2 ${spo2}% (< 94%)`);
    }
    if (symptomList.includes('Chest Pain')) {
      highReasons.push('Chest Pain reported');
    }
    if (symptomList.includes('Breathlessness')) {
      highReasons.push('Breathlessness reported');
    }

    if (highReasons.length > 0) {
      return {
        level: 'HIGH PRIORITY',
        reason: highReasons.join(' • '),
        hasInput: true
      };
    }

    const moderateReasons = [];
    if (hasTemp && temperature >= 99.5 && temperature <= 100.9) {
      moderateReasons.push(`Elevated Temp ${temperature.toFixed(1)}°F (99.5–100.9°F)`);
    }
    if (symptomList.includes('Persistent Cough') && symptomList.includes('Severe Fatigue')) {
      moderateReasons.push('Persistent Cough + Severe Fatigue');
    }

    if (moderateReasons.length > 0) {
      return {
        level: 'MODERATE',
        reason: moderateReasons.join(' • '),
        hasInput: true
      };
    }

    const hasAnyInput = hasTemp || hasSpo2 || symptomList.length > 0;
    return {
      level: 'NORMAL',
      reason: hasAnyInput
        ? 'All vitals & screened symptoms within standard range'
        : I18N[state.lang].triageAwaiting,
      hasInput: hasAnyInput
    };
  }

  function getLocalizedTriageLabel(level) {
    const t = I18N[state.lang];
    if (level === 'HIGH PRIORITY') return t.triageHighLabel;
    if (level === 'MODERATE') return t.triageModerateLabel;
    return t.triageNormalLabel;
  }

  function updateLiveTriagePreview() {
    const tempVal = dom.vitalTemp.value.trim();
    const spo2Val = dom.vitalSpo2.value.trim();
    const temp = tempVal === '' ? NaN : parseFloat(tempVal);
    const spo2 = spo2Val === '' ? NaN : parseInt(spo2Val, 10);

    const result = evaluateTriage({
      temperature: temp,
      spo2,
      symptoms: state.selectedSymptoms
    });

    // Vital input border highlighting
    dom.vitalTemp.classList.remove('alert-high', 'alert-moderate');
    if (!Number.isNaN(temp)) {
      if (temp >= 101.0) dom.vitalTemp.classList.add('alert-high');
      else if (temp >= 99.5) dom.vitalTemp.classList.add('alert-moderate');
    }

    dom.vitalSpo2.classList.remove('alert-high');
    if (!Number.isNaN(spo2) && spo2 < 94) {
      dom.vitalSpo2.classList.add('alert-high');
    }

    dom.triageBanner.classList.remove('normal', 'moderate', 'high');
    if (result.level === 'HIGH PRIORITY') {
      dom.triageBanner.classList.add('high');
    } else if (result.level === 'MODERATE') {
      dom.triageBanner.classList.add('moderate');
    } else {
      dom.triageBanner.classList.add('normal');
    }

    dom.triageLevelBadge.textContent = getLocalizedTriageLabel(result.level);
    dom.triageReasonText.textContent = result.reason;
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
    dom.patientDetailsHeading.textContent = t.patientDetailsHeading;
    dom.requiredHint.textContent = t.requiredHint;
    dom.labelPatientName.textContent = t.labelPatientName;
    dom.patientName.placeholder = t.placeholderName;
    dom.voiceMicBtn.setAttribute(
      'aria-label',
      state.lang === 'hi' ? 'रोगी के नाम के लिए वॉइस इनपुट' : 'Voice input for patient name'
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
    dom.tempRangeHint.textContent = t.tempRangeHint;
    dom.spo2RangeHint.textContent = t.spo2RangeHint;
    dom.bpRangeHint.textContent = t.bpRangeHint;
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

    // Translate symptom chips keeping canonical data-symptom intact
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
    const t = I18N[state.lang];
    const online = isEffectivelyOnline();

    dom.networkStatusPill.classList.toggle('online', online);
    dom.networkStatusPill.classList.toggle('offline', !online);
    dom.networkStatusText.textContent = online ? t.onlineStatus : t.offlineStatus;

    // Sync button state
    dom.syncNowBtn.classList.toggle('syncing', state.isSyncing);
    dom.syncNowLabel.textContent = state.isSyncing ? t.syncing : t.syncNow;

    // Voice Mic availability
    if (!SpeechRecognitionCtor) {
      dom.voiceMicBtn.disabled = true;
      dom.voiceMicBtn.title = t.voiceUnsupportedHint;
      dom.voiceHint.textContent = t.voiceUnsupportedHint;
    } else if (!online) {
      if (state.isListening && state.speechRecognition) {
        try {
          state.speechRecognition.abort();
        } catch (_) {}
      }
      dom.voiceMicBtn.disabled = true;
      dom.voiceMicBtn.classList.remove('listening');
      dom.voiceMicBtn.title = t.voiceOfflineHint;
      dom.voiceHint.textContent = t.voiceOfflineHint;
    } else {
      dom.voiceMicBtn.disabled = false;
      dom.voiceMicBtn.title = t.voiceReadyHint;
      if (!state.isListening) {
        dom.voiceHint.textContent = t.voiceReadyHint;
      }
    }

    // Pending badge refresh
    const pendingCount = state.allRecords.filter((r) => r.sync_status === 'pending').length;
    dom.pendingCountText.textContent = `${pendingCount} ${t.pendingWord}`;
    dom.pendingBadge.classList.toggle('has-pending', pendingCount > 0);
    dom.pendingBadge.classList.toggle('zero', pendingCount === 0);

    // Dashboard backend status indicator
    if (!online) {
      dom.dashApiStatus.textContent = 'Offline (Local Cache)';
      dom.dashApiStatus.style.color = '#991B1B';
    } else if (state.backendReachable) {
      dom.dashApiStatus.textContent = 'Connected (FastAPI + SQLite)';
      dom.dashApiStatus.style.color = '#065F46';
    } else {
      dom.dashApiStatus.textContent = 'Standby / Local Queue';
      dom.dashApiStatus.style.color = '#92400E';
    }
  }

  // ==================== WEB SPEECH API VOICE INPUT ====================
  function toggleVoiceDictation() {
    if (!SpeechRecognitionCtor || !isEffectivelyOnline()) return;

    if (state.isListening && state.speechRecognition) {
      state.speechRecognition.stop();
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    state.speechRecognition = recognition;
    recognition.lang = state.lang === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      state.isListening = true;
      dom.voiceMicBtn.classList.add('listening');
      dom.voiceHint.textContent = I18N[state.lang].voiceListeningHint;
    };

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        dom.patientName.value = transcript;
        dom.patientName.focus();
        showToast(`Voice captured: "${transcript}"`, 'success');
      }
    };

    recognition.onerror = (event) => {
      const code = event.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        showToast('Microphone permission denied by browser.', 'warning');
      } else if (code === 'network') {
        showToast('Speech service unreachable — please type patient name.', 'warning');
      } else if (code !== 'aborted' && code !== 'no-speech') {
        showToast(`Voice input stopped (${code}).`, 'info');
      }
    };

    recognition.onend = () => {
      state.isListening = false;
      dom.voiceMicBtn.classList.remove('listening');
      updateNetworkAndVoiceUI();
    };

    try {
      recognition.start();
    } catch (_) {
      state.isListening = false;
      dom.voiceMicBtn.classList.remove('listening');
    }
  }

  // ==================== DATA LOADING & SYNC ENGINE ====================
  async function refreshAllData({ fetchBackend = true } = {}) {
    let localRecords = [];
    try {
      localRecords = await window.SwasthDB.getAllRecords();
    } catch (err) {
      console.error('IndexedDB read failed:', err);
    }

    if (fetchBackend && isEffectivelyOnline()) {
      try {
        const resp = await fetch(`${API_BASE}/api/records`, { cache: 'no-store' });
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

    state.allRecords = localRecords;
    renderAllViews();
  }

  async function syncPendingRecords({ auto = false, silent = false } = {}) {
    if (state.isSyncing) return;

    if (!isEffectivelyOnline()) {
      if (!silent) {
        showToast('Offline Mode — records remain safely queued in IndexedDB.', 'warning');
      }
      return;
    }

    let pending = [];
    try {
      pending = await window.SwasthDB.getPendingRecords();
    } catch (err) {
      console.error('Failed to read pending records:', err);
      return;
    }

    if (pending.length === 0) {
      await refreshAllData({ fetchBackend: true });
      if (!auto && !silent) {
        showToast('All local records are already synced with PHC.', 'success');
      }
      return;
    }

    state.isSyncing = true;
    updateNetworkAndVoiceUI();

    try {
      const payload = pending.map((r) => ({
        record_id: r.record_id,
        patient_name: r.patient_name,
        age: Number(r.age),
        gender: r.gender,
        village: r.village,
        temperature: Number(r.temperature),
        spo2: Number(r.spo2),
        bp: r.bp,
        symptoms: Array.isArray(r.symptoms) ? r.symptoms : [],
        triage_level: r.triage_level,
        triage_reason: r.triage_reason,
        created_at: r.created_at
      }));

      const resp = await fetch(`${API_BASE}/api/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        throw new Error(`Sync HTTP ${resp.status}`);
      }

      const result = await resp.json();
      const syncedIds = Array.isArray(result.synced_ids)
        ? result.synced_ids
        : pending.map((p) => p.record_id);

      const syncedAt = new Date().toISOString();
      await window.SwasthDB.markRecordsSynced(syncedIds, syncedAt);
      state.backendReachable = true;
      state.lastSyncedAt = syncedAt;

      await refreshAllData({ fetchBackend: true });

      const count = syncedIds.length;
      const noun = count === 1 ? 'Record' : 'Records';
      if (auto) {
        showToast(`Auto-Synced ${count} ${noun}!`, 'success');
      } else {
        showToast(`Synced ${count} ${noun} to PHC Server!`, 'success');
      }
    } catch (err) {
      console.warn('Sync unreachable, staying safely queued:', err);
      state.backendReachable = false;
      if (!silent) {
        showToast('Saved Offline to IndexedDB (PHC server unreachable)', 'warning');
      }
      await refreshAllData({ fetchBackend: false });
    } finally {
      state.isSyncing = false;
      updateNetworkAndVoiceUI();
    }
  }

  // ==================== FORM SUBMISSION & RESET ====================
  function showFormError(msg) {
    dom.formErrorBanner.textContent = msg;
    dom.formErrorBanner.classList.remove('hidden');
  }

  function clearFormError() {
    dom.formErrorBanner.textContent = '';
    dom.formErrorBanner.classList.add('hidden');
  }

  function resetScreeningForm() {
    dom.screeningForm.reset();
    clearFormError();
    state.selectedGender = 'Male';
    state.selectedSymptoms.clear();

    document.querySelectorAll('.gender-pill').forEach((btn) => {
      const isMale = btn.dataset.gender === 'Male';
      btn.classList.toggle('active', isMale);
      btn.setAttribute('aria-checked', String(isMale));
    });

    dom.symptomChipsContainer.querySelectorAll('.symptom-chip').forEach((chip) => {
      chip.classList.remove('active');
      chip.setAttribute('aria-pressed', 'false');
    });

    updateLiveTriagePreview();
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

    const normalizedBp = `${bpMatch[1]}/${bpMatch[2]}`;
    const symptoms = Array.from(state.selectedSymptoms);
    const triage = evaluateTriage({ temperature, spo2, symptoms });

    const newRecord = {
      record_id: generateUuid(),
      patient_name: patientName,
      age,
      gender: state.selectedGender,
      village,
      temperature: Number(temperature.toFixed(1)),
      spo2,
      bp: normalizedBp,
      symptoms,
      triage_level: triage.level,
      triage_reason: triage.reason,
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

  // ==================== RENDERING: RECENT QUEUE & DASHBOARD ====================
  function renderTriageBadgeHtml(level) {
    if (level === 'HIGH PRIORITY') {
      return '<span class="badge badge-high">HIGH PRIORITY</span>';
    }
    if (level === 'MODERATE') {
      return '<span class="badge badge-moderate">MODERATE</span>';
    }
    return '<span class="badge badge-normal">NORMAL</span>';
  }

  function renderSyncBadgeHtml(syncStatus) {
    const t = I18N[state.lang];
    if (syncStatus === 'synced') {
      return `<span class="badge badge-synced">${escapeHtml(t.statusSynced)}</span>`;
    }
    return `<span class="badge badge-pending">${escapeHtml(t.statusPending)}</span>`;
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

        return `
          <div class="queue-item ${tierClass}">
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
              <span class="tabular-nums">${escapeHtml(rec.temperature)}°F • SpO2 ${escapeHtml(rec.spo2)}% • BP ${escapeHtml(rec.bp)}</span>
              <span>${escapeHtml(formatTimestamp(rec.created_at))}</span>
            </div>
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

  function renderDashboard() {
    const records = state.allRecords;
    const total = records.length;
    const highCount = records.filter((r) => r.triage_level === 'HIGH PRIORITY').length;
    const moderateCount = records.filter((r) => r.triage_level === 'MODERATE').length;
    const normalCount = records.filter((r) => r.triage_level === 'NORMAL').length;
    const syncedCount = records.filter((r) => r.sync_status === 'synced').length;
    const pendingCount = records.filter((r) => r.sync_status === 'pending').length;

    // KPI Cards
    dom.kpiTotal.textContent = String(total);
    dom.kpiHigh.textContent = String(highCount);
    dom.kpiSynced.textContent = String(syncedCount);
    dom.kpiPending.textContent = String(pendingCount);

    dom.kpiHighCard.classList.toggle('has-alerts', highCount > 0);
    dom.navHighPriorityPill.textContent = String(highCount);
    dom.navHighPriorityPill.classList.toggle('hidden', highCount === 0);

    dom.dashLastSynced.textContent = state.lastSyncedAt
      ? formatTimestamp(state.lastSyncedAt)
      : syncedCount > 0
        ? 'Synced'
        : 'Pending first sync';

    const highShare = total > 0 ? Math.round((highCount / total) * 100) : 0;
    dom.dashHighShare.textContent = `${highShare}%`;

    // Filter pill counts
    dom.countAll.textContent = String(total);
    dom.countHigh.textContent = String(highCount);
    dom.countModerate.textContent = String(moderateCount);
    dom.countNormal.textContent = String(normalCount);

    // Donut SVG
    renderDonutChart(highCount, moderateCount, normalCount);

    // Filter + Search Table
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = records.filter((r) => {
      const matchesTier = state.dashFilter === 'ALL' || r.triage_level === state.dashFilter;
      if (!matchesTier) return false;
      if (!q) return true;
      return (
        (r.patient_name || '').toLowerCase().includes(q) ||
        (r.village || '').toLowerCase().includes(q)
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
        const symptoms = Array.isArray(rec.symptoms) && rec.symptoms.length > 0
          ? rec.symptoms.map((s) => `<span class="symptom-mini-tag">${escapeHtml(s)}</span>`).join('')
          : '<span class="table-patient-meta">None reported</span>';

        return `
          <tr class="${rec.triage_level === 'HIGH PRIORITY' ? 'row-high' : ''}">
            <td>
              <div class="table-patient-name">${escapeHtml(rec.patient_name)}</div>
              <div class="table-patient-meta">${escapeHtml(rec.age)} yrs • ${escapeHtml(rec.gender)}</div>
            </td>
            <td>${escapeHtml(rec.village)}</td>
            <td>
              <div class="vitals-cell tabular-nums">
                <span class="vital-mini ${isHighTemp ? 'flagged' : ''}">${escapeHtml(rec.temperature)}°F</span>
                <span class="vital-mini ${isLowSpo2 ? 'flagged' : ''}">SpO2 ${escapeHtml(rec.spo2)}%</span>
                <span class="vital-mini">BP ${escapeHtml(rec.bp)}</span>
              </div>
            </td>
            <td>
              <div class="symptom-mini-list">${symptoms}</div>
            </td>
            <td>
              ${renderTriageBadgeHtml(rec.triage_level)}
              <div class="triage-reason-sub">${escapeHtml(rec.triage_reason || '')}</div>
            </td>
            <td>${renderSyncBadgeHtml(rec.sync_status)}</td>
            <td class="tabular-nums">${escapeHtml(formatTimestamp(rec.created_at))}</td>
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
        symptoms: ['Fever', 'Breathlessness', 'Chest Pain']
      },
      {
        record_id: 'demo-sv-002',
        patient_name: 'Sunita Devi',
        age: 34,
        gender: 'Female',
        village: 'Sundarpur',
        temperature: 100.2,
        spo2: 96,
        bp: '118/76',
        symptoms: ['Persistent Cough', 'Severe Fatigue']
      },
      {
        record_id: 'demo-sv-003',
        patient_name: 'Mahesh Yadav',
        age: 64,
        gender: 'Male',
        village: 'Nayagaon - Ward 4',
        temperature: 101.4,
        spo2: 92,
        bp: '136/86',
        symptoms: ['Fever', 'Persistent Cough', 'Dizziness']
      },
      {
        record_id: 'demo-sv-004',
        patient_name: 'Kavita Sharma',
        age: 26,
        gender: 'Female',
        village: 'Pipra Kalan',
        temperature: 98.4,
        spo2: 99,
        bp: '116/74',
        symptoms: []
      }
    ].map((item, idx) => {
      const triage = evaluateTriage(item);
      return {
        ...item,
        triage_level: triage.level,
        triage_reason: triage.reason,
        created_at: new Date(now - (4 - idx) * 9 * 60 * 1000).toISOString(),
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
      showToast('Loaded & synced 4 realistic rural screening cases!', 'success');
    } else {
      showToast('Loaded 4 demo cases into IndexedDB (Offline Queue).', 'warning');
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
      'Village / Ward',
      'Temperature (F)',
      'SpO2 (%)',
      'Blood Pressure',
      'Symptoms',
      'Preliminary Triage Level',
      'Triage Trigger Reason',
      'Screened At',
      'Synced At'
    ];

    const rows = synced.map((r) => [
      r.record_id,
      r.patient_name,
      r.age,
      r.gender,
      r.village,
      r.temperature,
      r.spo2,
      r.bp,
      Array.isArray(r.symptoms) ? r.symptoms.join('; ') : '',
      r.triage_level,
      r.triage_reason,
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
      const resp = await fetch(`${API_BASE}/api/records/reset`, { method: 'DELETE' });
      if (!resp.ok) {
        throw new Error(`Reset failed (${resp.status})`);
      }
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
    // Tab switching
    dom.tabScreeningBtn.addEventListener('click', () => switchTab('screening'));
    dom.tabDashboardBtn.addEventListener('click', () => switchTab('dashboard'));

    // Language switch
    dom.langEnBtn.addEventListener('click', () => {
      state.lang = 'en';
      applyLanguage();
    });
    dom.langHiBtn.addEventListener('click', () => {
      state.lang = 'hi';
      applyLanguage();
    });

    // Offline Simulator Toggle
    dom.simulateOfflineToggle.addEventListener('change', async (e) => {
      state.simulateOffline = e.target.checked;
      updateNetworkAndVoiceUI();
      if (state.simulateOffline) {
        showToast('Offline Mode Simulated — screenings will queue in IndexedDB.', 'warning');
      } else if (state.realOnline) {
        await syncPendingRecords({ auto: true, silent: false });
      }
    });

    // Real Browser Network Events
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

    // Sync Now button
    dom.syncNowBtn.addEventListener('click', () => syncPendingRecords({ auto: false, silent: false }));

    // Gender pills
    document.querySelectorAll('.gender-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedGender = btn.dataset.gender;
        document.querySelectorAll('.gender-pill').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-checked', String(active));
        });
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

    // Live triage updates as vitals change
    dom.vitalTemp.addEventListener('input', updateLiveTriagePreview);
    dom.vitalSpo2.addEventListener('input', updateLiveTriagePreview);

    // Voice dictation
    dom.voiceMicBtn.addEventListener('click', toggleVoiceDictation);

    // Form submit & clear
    dom.screeningForm.addEventListener('submit', handleFormSubmit);
    dom.clearFormBtn.addEventListener('click', resetScreeningForm);

    // Dashboard actions
    dom.loadDemoBtn.addEventListener('click', loadDemoData);
    dom.emptyLoadDemoBtn.addEventListener('click', loadDemoData);
    dom.exportCsvBtn.addEventListener('click', exportCsvReport);
    dom.resetDemoBtn.addEventListener('click', resetDemoData);

    // Dashboard filter pills
    document.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.dashFilter = pill.dataset.filter;
        document.querySelectorAll('.filter-pill').forEach((p) => {
          p.classList.toggle('active', p === pill);
        });
        renderDashboard();
      });
    });

    // Dashboard search
    dom.dashboardSearch.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderDashboard();
    });
  }

  async function registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      try {
        await navigator.serviceWorker.register('./sw.js');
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

    // Auto-sync any previously queued local records on startup if online
    if (isEffectivelyOnline()) {
      const pending = state.allRecords.filter((r) => r.sync_status === 'pending');
      if (pending.length > 0) {
        await syncPendingRecords({ auto: true, silent: false });
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
