/**
 * Axomগণিত Pro Commercial Client
 * Features:
 * 1. Photo OCR Vision Solver (Camera / File upload)
 * 2. Exam Mode Switcher (School SEBA vs. ADRE/APSC Competitive)
 * 3. Previous Year Questions (PYQ) Bank Integration
 * 4. Dual Backend / Client Fallback Solver
 * 5. KaTeX Mathematical Formatting
 */

// DOM Elements
const chatBox = document.getElementById('chatBox');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const clearInputBtn = document.getElementById('clearInputBtn');
const cameraBtn = document.getElementById('cameraBtn');
const photoInput = document.getElementById('photoInput');
const imagePreviewBar = document.getElementById('imagePreviewBar');
const imagePreviewThumb = document.getElementById('imagePreviewThumb');
const imagePreviewName = document.getElementById('imagePreviewName');
const removeImgBtn = document.getElementById('removeImgBtn');
const exampleSlider = document.getElementById('exampleSlider');
const mathKeypad = document.getElementById('mathKeypad');
const themeToggle = document.getElementById('themeToggle');
const modeSchoolBtn = document.getElementById('modeSchoolBtn');
const modeCompBtn = document.getElementById('modeCompBtn');
const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const geminiApiKeyInput = document.getElementById('geminiApiKeyInput');
const backendUrlInput = document.getElementById('backendUrlInput');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');
const removeApiKeyBtn = document.getElementById('removeApiKeyBtn');

// Cropper DOM Elements
const cropperModal = document.getElementById('cropperModal');
const closeCropModalBtn = document.getElementById('closeCropModalBtn');
const imageToCrop = document.getElementById('imageToCrop');
const rotateCropBtn = document.getElementById('rotateCropBtn');
const resetCropBtn = document.getElementById('resetCropBtn');
const cancelCropBtn = document.getElementById('cancelCropBtn');
const applyCropBtn = document.getElementById('applyCropBtn');
const openRecropBtn = document.getElementById('openRecropBtn');

let cropperInstance = null;
let originalRawImage = null; // keeps original high-res image so user can re-crop

// State
let currentMode = 'school'; // 'school' | 'competitive'
let currentLang = localStorage.getItem('axomganit_lang') || 'as'; // 'as' | 'bilingual' | 'en'
let userApiKey = localStorage.getItem('axomganit_gemini_key') || '';
let backendApiUrl = localStorage.getItem('axomganit_backend_url') || '';
let selectedImageBase64 = null;
let selectedImageMime = 'image/jpeg';
geminiApiKeyInput.value = userApiKey;
backendUrlInput.value = backendApiUrl;

// Theme
const savedTheme = localStorage.getItem('axomganit_theme') || 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);
themeToggle.textContent = savedTheme === 'light' ? '☀️' : '🌙';

themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('axomganit_theme', next);
  themeToggle.textContent = next === 'light' ? '☀️' : '🌙';
});

// Language Switching (অসমীয়া / Bilingual / English)
const langBtns = document.querySelectorAll('.lang-btn');
function setLanguage(lang, announce = true) {
  currentLang = ['as', 'bilingual', 'en'].includes(lang) ? lang : 'as';
  localStorage.setItem('axomganit_lang', currentLang);
  langBtns.forEach(btn => {
    if (btn.getAttribute('data-lang') === currentLang) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  if (announce) {
    if (currentLang === 'en') {
      appendBotMessage("🌐 **Language set to English:** All mathematical solutions and step-by-step explanations will now be generated in English.");
    } else if (currentLang === 'bilingual') {
      appendBotMessage("🌐 **ভাষা: দ্বিভাষিক (Bilingual - অসমীয়া + English):** ব্যাখ্যাসমূহ অসমীয়াত থাকিব আৰু সকলো গুৰুত্বপূৰ্ণ গাণিতিক শব্দ/সূত্ৰ বন্ধনীৰ ভিতৰত ইংৰাজীত প্ৰদান কৰা হ'ব (যেনে: চক্ৰবৃদ্ধি সূত (Compound Interest), অতিভুজ (Hypotenuse))।");
    } else {
      appendBotMessage("🌐 **ভাষা: বিশুদ্ধ অসমীয়া (Assamese):** এতিয়া সকলো সমাধান বিশুদ্ধ অসমীয়া লিপিত প্ৰদান কৰা হ'ব।");
    }
  }
}

langBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    setLanguage(btn.getAttribute('data-lang'), true);
  });
});
// Set initial language styling without announcing on cold load
setLanguage(currentLang, false);

// -------------------------------------------------------------
// Socratic Hint Mode (Feature A)
// -------------------------------------------------------------
let currentHintMode = localStorage.getItem('axomganit_hint_mode') === 'true';
const hintModeBtn = document.getElementById('hintModeBtn');
const hintStatusPill = document.getElementById('hintStatusPill');

function updateHintModeUI(announce = false) {
  if (hintModeBtn && hintStatusPill) {
    if (currentHintMode) {
      hintModeBtn.classList.add('active');
      hintModeBtn.setAttribute('aria-pressed', 'true');
      hintStatusPill.textContent = 'অন';
    } else {
      hintModeBtn.classList.remove('active');
      hintModeBtn.setAttribute('aria-pressed', 'false');
      hintStatusPill.textContent = 'বন্ধ';
    }
  }
  localStorage.setItem('axomganit_hint_mode', currentHintMode ? 'true' : 'false');
  if (announce) {
    if (currentHintMode) {
      appendBotMessage("💡 **বাধা ভঙা সংকেত মোড সক্ৰিয় (Socratic Hint Mode ON):** এতিয়া প্ৰশ্ন সমাধান কৰোঁতে একেবাৰতে সমগ্ৰ উত্তৰ প্ৰকাশ কৰা নহ'ব। আপোনাক প্ৰথমে **সংকেত ১ (মূল সূত্ৰ আৰু ধাৰণা)** দিয়া হ'ব, তাৰ পিছত আপুনি বিচৰা অনুসৰি **সংকেত ২ (প্ৰথম ধাপ)** আৰু শেষত **সম্পূৰ্ণ সমাধান** চাব পাৰিব!");
    } else {
      appendBotMessage("ℹ️ **সংকেত মোড বন্ধ কৰা হ'ল:** এতিয়া স্বাভাৱিক ধৰণে প্ৰত্যক্ষ সম্পূৰ্ণ সমাধান প্ৰদৰ্শন কৰা হ'ব।");
    }
  }
}

if (hintModeBtn) {
  hintModeBtn.addEventListener('click', () => {
    currentHintMode = !currentHintMode;
    updateHintModeUI(true);
  });
}
updateHintModeUI(false);

// Mode Switching (School vs Competitive)
modeSchoolBtn.addEventListener('click', () => {
  currentMode = 'school';
  modeSchoolBtn.classList.add('active');
  modeCompBtn.classList.remove('active', 'competitive');
  renderExampleChips();
  appendBotMessage("🎓 **বিদ্যালয় আৰু বোৰ্ড মোড (SEBA/AHSEC) নিৰ্বাচিত হৈছে:** এতিয়া সকলো প্ৰশ্নৰ বিশদ **ধাপ-ধাপে (step-by-step)** মাৰ্কিং আঁচনি অনুসৰি সমাধান পাব।");
});

modeCompBtn.addEventListener('click', () => {
  currentMode = 'competitive';
  modeCompBtn.classList.add('active', 'competitive');
  modeSchoolBtn.classList.remove('active');
  renderExampleChips();
  appendBotMessage("⚡ **প্ৰতিযোগিতামূলক পৰীক্ষা মোড (ADRE / APSC) নিৰ্বাচিত হৈছে:** এতিয়া প্ৰশ্নসমূহ **৩০ ছেকেণ্ডৰ চৰ্টকাট ট্ৰিক, অনুপাত বা ল.সা.গু. পদ্ধতিৰে** সমাধান পাব।");
});

// Settings Modal
settingsBtn.addEventListener('click', () => settingsModal.classList.add('active'));
closeModalBtn.addEventListener('click', () => settingsModal.classList.remove('active'));
settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) settingsModal.classList.remove('active');
});

saveApiKeyBtn.addEventListener('click', () => {
  const key = geminiApiKeyInput.value.trim();
  const backend = backendUrlInput.value.trim();
  userApiKey = key;
  backendApiUrl = backend;
  if (key) localStorage.setItem('axomganit_gemini_key', key);
  else localStorage.removeItem('axomganit_gemini_key');
  if (backend) localStorage.setItem('axomganit_backend_url', backend);
  else localStorage.removeItem('axomganit_backend_url');
  settingsModal.classList.remove('active');
  appendBotMessage("✅ ছেটিংছ সফলতাৰে সংৰক্ষিত হ'ল! আপুনি এতিয়া ফটো তুলি বা টাইপ কৰি সমাধান লাভ কৰিব পাৰে।");
});

removeApiKeyBtn.addEventListener('click', () => {
  userApiKey = '';
  backendApiUrl = '';
  localStorage.removeItem('axomganit_gemini_key');
  localStorage.removeItem('axomganit_backend_url');
  geminiApiKeyInput.value = '';
  backendUrlInput.value = '';
  settingsModal.classList.remove('active');
  appendBotMessage("ℹ️ ব্যক্তিগত ছেটিংছ মচি পেলোৱা হ'ল।");
});

// -------------------------------------------------------------
// User Authentication, Daily Quota & Pro Subscription Manager
// -------------------------------------------------------------
const authBtn = document.getElementById('authBtn');
const authBtnIcon = document.getElementById('authBtnIcon');
const authBtnLabel = document.getElementById('authBtnLabel');
const authModal = document.getElementById('authModal');
const closeAuthModalBtn = document.getElementById('closeAuthModalBtn');
const quotaAlertBanner = document.getElementById('quotaAlertBanner');
const userNameDisplay = document.getElementById('userNameDisplay');
const userEmailDisplay = document.getElementById('userEmailDisplay');
const userPlanBadge = document.getElementById('userPlanBadge');
const userAvatarInitial = document.getElementById('userAvatarInitial');
const quotaCountText = document.getElementById('quotaCountText');
const quotaBarFill = document.getElementById('quotaBarFill');
const googleLoginBtn = document.getElementById('googleLoginBtn');
const authLogoutBtn = document.getElementById('authLogoutBtn');

let currentUserId = localStorage.getItem('axomganit_user_id') || '';
let currentUserProfile = null;

function getOrCreateUserId() {
  if (!currentUserId) {
    currentUserId = 'guest_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
    localStorage.setItem('axomganit_user_id', currentUserId);
  }
  return currentUserId;
}

// Generate authenticated HTTP headers with Supabase Bearer JWT when available
async function getAuthHeaders(extraHeaders = {}) {
  const headers = { ...extraHeaders };
  if (supabaseClient) {
    try {
      const { data } = await supabaseClient.auth.getSession();
      if (data?.session?.access_token) {
        headers['Authorization'] = `Bearer ${data.session.access_token}`;
      }
    } catch (e) {}
  }
  const uid = getOrCreateUserId();
  headers['x-user-id'] = uid;
  return headers;
}

async function fetchUserProfile() {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(getApiEndpoint('/api/user/profile'), { headers });
    if (res.ok) {
      const data = await res.json();
      if (data && data.profile) {
        currentUserProfile = data.profile;
        renderUserAuthUI(currentUserProfile);
      }
    }
  } catch (err) {
    console.warn('Could not fetch user profile:', err);
  }
}

function renderUserAuthUI(profile) {
  if (!profile) return;

  const isPro = Boolean(profile.isPro);
  const count = profile.daily_solve_count || 0;
  const limit = profile.daily_limit || 5;
  const pct = isPro ? 100 : Math.min(100, Math.round((count / limit) * 100));

  // Update Header Button
  if (isPro) {
    authBtn.classList.add('is-pro');
    authBtnIcon.textContent = '👑';
    authBtnLabel.textContent = 'PRO সদস্য';
  } else {
    authBtn.classList.remove('is-pro');
    authBtnIcon.textContent = '👤';
    authBtnLabel.textContent = profile.email && !profile.email.includes('guest') ? 'একাউণ্ট' : 'লগইন / Pro';
  }

  // Update Modal Profile Card
  userNameDisplay.textContent = profile.full_name || 'মেধাৱী শিক্ষাৰ্থী';
  userEmailDisplay.textContent = profile.email || 'অতিথি ব্যৱহাৰকাৰী (Guest)';
  userAvatarInitial.textContent = (profile.full_name ? profile.full_name.charAt(0) : '👤').toUpperCase();

  if (isPro) {
    userPlanBadge.className = 'plan-badge pro';
    const planName = profile.planName || 'Pro সদস্য (Active)';
    userPlanBadge.textContent = '👑 ' + planName;
    quotaCountText.textContent = 'সীমাহীন সমাধান (Unlimited Pro)';
    quotaBarFill.style.width = '100%';
    quotaBarFill.className = 'quota-bar-fill';
  } else {
    userPlanBadge.className = 'plan-badge free';
    userPlanBadge.textContent = 'বিনামূলীয়া সেৱা (Free Plan)';
    const maxLimit = profile.daily_limit || 2;
    quotaCountText.textContent = `${count} / ${maxLimit} ব্যৱহাৰ হ'ল (বাকি ${profile.remaining_solves} টা)`;
    quotaBarFill.style.width = `${pct}%`;
    quotaBarFill.className = pct >= 100 ? 'quota-bar-fill danger' : (pct >= 60 ? 'quota-bar-fill warning' : 'quota-bar-fill');
  }

  if (profile.email && !profile.email.includes('guest')) {
    authLogoutBtn.style.display = 'block';
    googleLoginBtn.style.display = 'none';
  } else {
    authLogoutBtn.style.display = 'none';
    googleLoginBtn.style.display = 'flex';
  }
}

function openAuthModalWithQuotaAlert() {
  quotaAlertBanner.style.display = 'block';
  authModal.classList.add('active');
  fetchUserProfile();
}

let currentPaymentOrder = null;

const authPlansView = document.getElementById('authPlansView');
const authPaymentView = document.getElementById('authPaymentView');
const backToPlansBtn = document.getElementById('backToPlansBtn');
const checkoutPlanName = document.getElementById('checkoutPlanName');
const checkoutPlanPrice = document.getElementById('checkoutPlanPrice');
const checkoutPayeeName = document.getElementById('checkoutPayeeName');
const checkoutPayeeUpi = document.getElementById('checkoutPayeeUpi');
const checkoutOrderId = document.getElementById('checkoutOrderId');
const dynamicQrImg = document.getElementById('dynamicQrImg');
const mobileUpiIntentBtn = document.getElementById('mobileUpiIntentBtn');
const upiMobileInput = document.getElementById('upiMobileInput');
const upiUtrInput = document.getElementById('upiUtrInput');
const verifyUtrBtn = document.getElementById('verifyUtrBtn');
const utrFeedbackMsg = document.getElementById('utrFeedbackMsg');

function showPlansView() {
  if (authPaymentView) authPaymentView.style.display = 'none';
  if (authPlansView) authPlansView.style.display = 'block';
  currentPaymentOrder = null;
}

function showPaymentView() {
  if (authPlansView) authPlansView.style.display = 'none';
  if (authPaymentView) authPaymentView.style.display = 'block';
  if (upiMobileInput && currentUserProfile?.mobile) {
    upiMobileInput.value = currentUserProfile.mobile;
  }
}

if (backToPlansBtn) {
  backToPlansBtn.addEventListener('click', () => {
    showPlansView();
  });
}

async function openUpiPaymentCheckout(planId, price) {
  try {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(getApiEndpoint('/api/subscription/create-order'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId })
    });

    const data = await res.json();
    if (data && data.success) {
      currentPaymentOrder = data;
      checkoutPlanName.textContent = data.plan?.name || 'Pro সদস্যতা';
      checkoutPlanPrice.textContent = `₹${data.amount}`;
      checkoutPayeeName.textContent = data.payeeName || 'AxomGanit Pro';
      checkoutPayeeUpi.textContent = data.payeeUpi || 'axomganit@upi';
      checkoutOrderId.textContent = data.orderId;
      mobileUpiIntentBtn.href = data.upiUrl;
      dynamicQrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(data.upiUrl)}`;
      
      if (upiUtrInput) upiUtrInput.value = '';
      if (upiMobileInput && !upiMobileInput.value && currentUserProfile?.mobile) {
        upiMobileInput.value = currentUserProfile.mobile;
      }
      utrFeedbackMsg.style.display = 'none';
      showPaymentView();
    } else {
      alert('অৰ্ডাৰ সৃষ্টি কৰাত সমস্যা হৈছে: ' + (data?.error || 'পুনৰ চেষ্টা কৰক'));
    }
  } catch (err) {
    alert('অৰ্ডাৰ সৃষ্টি কৰাত সমস্যা হৈছে: ' + err.message);
  }
}

if (verifyUtrBtn) {
  verifyUtrBtn.addEventListener('click', async () => {
    const cleanMobile = upiMobileInput ? upiMobileInput.value.replace(/\D/g, '').trim() : '';
    if (!cleanMobile || cleanMobile.length !== 10) {
      utrFeedbackMsg.style.display = 'block';
      utrFeedbackMsg.style.background = 'rgba(239, 68, 68, 0.15)';
      utrFeedbackMsg.style.color = '#ef4444';
      utrFeedbackMsg.style.border = '1px solid rgba(239, 68, 68, 0.3)';
      utrFeedbackMsg.innerHTML = '⚠️ অনুগ্ৰহ কৰি আপোনাৰ ১০-ডিজিটৰ শুদ্ধ WhatsApp / ম’বাইল নম্বৰ দিয়ক (যাতে এডমিনে সক্ৰিয় কৰাৰ জাননী দিব পাৰে)।';
      if (upiMobileInput) upiMobileInput.focus();
      return;
    }

    const cleanUtr = upiUtrInput ? upiUtrInput.value.replace(/\D/g, '').trim() : '';
    if (!cleanUtr || cleanUtr.length !== 12) {
      utrFeedbackMsg.style.display = 'block';
      utrFeedbackMsg.style.background = 'rgba(239, 68, 68, 0.15)';
      utrFeedbackMsg.style.color = '#ef4444';
      utrFeedbackMsg.style.border = '1px solid rgba(239, 68, 68, 0.3)';
      utrFeedbackMsg.innerHTML = '⚠️ অনুগ্ৰহ কৰি ১২-ডিজিটৰ শুদ্ধ UPI Transaction ID (UTR) লিখক (যেনে: 429182716253)';
      if (upiUtrInput) upiUtrInput.focus();
      return;
    }

    if (!currentPaymentOrder) {
      alert('অনুগ্ৰহ কৰি প্ৰথমে এটা প্লেন বাছক।');
      showPlansView();
      return;
    }

    verifyUtrBtn.disabled = true;
    verifyUtrBtn.textContent = '⏳ জমা কৰা হৈছে...';
    utrFeedbackMsg.style.display = 'block';
    utrFeedbackMsg.style.background = 'rgba(59, 130, 246, 0.15)';
    utrFeedbackMsg.style.color = '#3b82f6';
    utrFeedbackMsg.style.border = '1px solid rgba(59, 130, 246, 0.3)';
    utrFeedbackMsg.innerHTML = '🔄 ছাৰ্ভাৰত UTR অনুৰোধ জমা দিয়া হৈছে...';

    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(getApiEndpoint('/api/subscription/submit-utr'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          orderId: currentPaymentOrder.orderId,
          utr: cleanUtr,
          planId: currentPaymentOrder.plan.id,
          email: currentUserProfile?.email || '',
          name: currentUserProfile?.full_name || 'মেধাৱী শিক্ষাৰ্থী',
          mobile: cleanMobile
        })
      });

      const result = await res.json();
      if (result && result.success) {
        utrFeedbackMsg.style.background = 'rgba(245, 158, 11, 0.15)';
        utrFeedbackMsg.style.color = '#f59e0b';
        utrFeedbackMsg.style.border = '1px solid rgba(245, 158, 11, 0.3)';
        utrFeedbackMsg.innerHTML = `
          <div style="text-align:left;">
            <div style="font-weight:700; font-size:0.95rem; margin-bottom:4px; color:#fbbf24;">⏳ আপোনাৰ UTR জমা হৈছে (পৰীক্ষা চলি আছে)!</div>
            <div style="font-size:0.78rem; line-height:1.4; color:var(--text-main);">
              আমাৰ এডমিনে আপোনাৰ পেমেণ্ট পৰীক্ষা কৰি আছে। এডমিনে অনুমোদন কৰাৰ লগে লগে আপোনাৰ একাউণ্ট স্বয়ংক্ৰিয়ভাৱে Pro হৈ পৰিব।
            </div>
            <div style="font-size:0.73rem; margin-top:6px; color:#10b981; font-weight:600;">
              🔄 লাইভ স্থিতি পৰীক্ষা চলি আছে...
            </div>
          </div>
        `;

        verifyUtrBtn.textContent = '⏳ অনুমোদন বাকী (Pending)';

        // Start live polling for admin approval
        const pollTimer = setInterval(async () => {
          try {
            const statusRes = await fetch(getApiEndpoint(`/api/subscription/status?orderId=${encodeURIComponent(currentPaymentOrder.orderId)}`), {
              headers: { 'x-user-id': uid }
            });
            const statusData = await statusRes.json();
            if (statusData && (statusData.status === 'completed' || statusData.isPro)) {
              clearInterval(pollTimer);
              utrFeedbackMsg.style.background = 'rgba(16, 185, 129, 0.15)';
              utrFeedbackMsg.style.color = '#10b981';
              utrFeedbackMsg.style.border = '1px solid rgba(16, 185, 129, 0.3)';
              utrFeedbackMsg.innerHTML = `🎉 <strong>অভিনন্দন! আপোনাৰ পেমেণ্ট অনুমোদিত হ’ল!</strong><br><small>Pro চাবস্ক্ৰিপশ্বন সম্পূৰ্ণ সক্ৰিয় হৈছে।</small>`;

              fetchUserProfile();
              quotaAlertBanner.style.display = 'none';

              setTimeout(() => {
                authModal.classList.remove('active');
                showPlansView();
                verifyUtrBtn.disabled = false;
                verifyUtrBtn.textContent = 'নিশ্চিত কৰক';
              }, 2500);
            } else if (statusData && statusData.status === 'rejected') {
              clearInterval(pollTimer);
              utrFeedbackMsg.style.background = 'rgba(239, 68, 68, 0.15)';
              utrFeedbackMsg.style.color = '#ef4444';
              utrFeedbackMsg.style.border = '1px solid rgba(239, 68, 68, 0.3)';
              utrFeedbackMsg.innerHTML = `⚠️ আপোনাৰ পেমেণ্ট বাতিল কৰা হ’ল: ${statusData.order?.rejectedReason || 'টকা প্ৰাপ্ত হোৱা নাই বা ভুৱা UTR'}`;
              verifyUtrBtn.disabled = false;
              verifyUtrBtn.textContent = 'পুনৰ চেষ্টা কৰক';
            }
          } catch (e) {}
        }, 6000);

      } else {
        utrFeedbackMsg.style.background = 'rgba(239, 68, 68, 0.15)';
        utrFeedbackMsg.style.color = '#ef4444';
        utrFeedbackMsg.style.border = '1px solid rgba(239, 68, 68, 0.3)';
        utrFeedbackMsg.innerHTML = `⚠️ ${result?.error || 'অনুপ্ৰৱেশ জমা দিয়াত ব্যৰ্থ হৈছে।'}`;
        verifyUtrBtn.disabled = false;
        verifyUtrBtn.textContent = 'নিশ্চিত কৰক';
      }
    } catch (err) {
      utrFeedbackMsg.style.background = 'rgba(239, 68, 68, 0.15)';
      utrFeedbackMsg.style.color = '#ef4444';
      utrFeedbackMsg.style.border = '1px solid rgba(239, 68, 68, 0.3)';
      utrFeedbackMsg.innerHTML = `⚠️ সংযোগত ত্ৰুটি: ${err.message}`;
      verifyUtrBtn.disabled = false;
      verifyUtrBtn.textContent = 'নিশ্চিত কৰক';
    }
  });
}

authBtn.addEventListener('click', () => {
  quotaAlertBanner.style.display = 'none';
  showPlansView();
  authModal.classList.add('active');
  fetchUserProfile();
});

closeAuthModalBtn.addEventListener('click', () => {
  authModal.classList.remove('active');
  showPlansView();
});

authModal.addEventListener('click', (e) => {
  if (e.target === authModal) {
    authModal.classList.remove('active');
    showPlansView();
  }
});

document.querySelectorAll('.plan-action-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    const plan = btn.getAttribute('data-plan');
    const price = btn.getAttribute('data-price');
    const origText = btn.textContent;
    btn.textContent = '⏳ প্ৰস্তুত হৈছে...';
    try {
      await openUpiPaymentCheckout(plan, price);
    } finally {
      btn.textContent = origText;
    }
  });
});

// Category Switcher (Std 1-12 vs Govt Exams)
const planTabSchool = document.getElementById('planTabSchool');
const planTabGovt = document.getElementById('planTabGovt');
const plansGridSchool = document.getElementById('plansGridSchool');
const plansGridGovt = document.getElementById('plansGridGovt');

if (planTabSchool && planTabGovt && plansGridSchool && plansGridGovt) {
  planTabSchool.addEventListener('click', () => {
    planTabSchool.style.background = 'var(--surface)';
    planTabSchool.style.color = 'var(--text-main)';
    planTabSchool.style.boxShadow = '0 2px 6px rgba(0,0,0,0.15)';
    planTabGovt.style.background = 'transparent';
    planTabGovt.style.color = 'var(--text-dim)';
    planTabGovt.style.boxShadow = 'none';
    plansGridSchool.style.display = 'grid';
    plansGridGovt.style.display = 'none';
  });

  planTabGovt.addEventListener('click', () => {
    planTabGovt.style.background = 'var(--surface)';
    planTabGovt.style.color = 'var(--text-main)';
    planTabGovt.style.boxShadow = '0 2px 6px rgba(0,0,0,0.15)';
    planTabSchool.style.background = 'transparent';
    planTabSchool.style.color = 'var(--text-dim)';
    planTabSchool.style.boxShadow = 'none';
    plansGridGovt.style.display = 'grid';
    plansGridSchool.style.display = 'none';
  });
}

let supabaseClient = null;

async function initSupabaseClient() {
  try {
    const res = await fetch(getApiEndpoint('/api/config'));
    if (res.ok) {
      const config = await res.json();
      if (config.supabaseUrl && config.supabaseAnonKey && window.supabase) {
        supabaseClient = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
        console.log('✅ Supabase Browser Client initialized');

        // Check active session on load
        const { data: sessionData } = await supabaseClient.auth.getSession();
        if (sessionData && sessionData.session && sessionData.session.user) {
          syncSupabaseSessionUser(sessionData.session.user);
        }

        // Listen for Google Auth redirects & sign ins
        supabaseClient.auth.onAuthStateChange(async (event, session) => {
          if (session && session.user) {
            syncSupabaseSessionUser(session.user);
          } else if (event === 'SIGNED_OUT') {
            currentUserId = '';
            currentUserProfile = null;
            localStorage.removeItem('axomganit_user_id');
            fetchUserProfile();
          }
        });
      }
    }
  } catch (err) {
    console.warn('Supabase browser client init error:', err);
  }
}

async function syncSupabaseSessionUser(user) {
  if (!user) return;
  currentUserId = user.id;
  localStorage.setItem('axomganit_user_id', user.id);
  const fullName = user.user_metadata?.full_name || user.email.split('@')[0];
  const avatarUrl = user.user_metadata?.avatar_url || '';
  const email = user.email;

  const headers = await getAuthHeaders({
    'x-user-email': email,
    'x-user-name': fullName,
    'x-user-avatar': avatarUrl
  });

  const res = await fetch(getApiEndpoint('/api/user/profile'), { headers });
  if (res.ok) {
    const data = await res.json();
    currentUserProfile = data.profile;
    renderUserAuthUI(currentUserProfile);
  }
}

googleLoginBtn.addEventListener('click', async () => {
  if (supabaseClient) {
    googleLoginBtn.innerHTML = `<span>⏳</span> Google-লৈ নিয়া হৈছে...`;
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + window.location.pathname
      }
    });
    if (error) {
      alert('Google Login ত্ৰুটি: ' + error.message);
      googleLoginBtn.innerHTML = `Google একাউণ্টৰে লগইন কৰক (Continue with Google)`;
    }
    return;
  }

  // Graceful local fallback if Supabase credentials are not yet configured in .env
  const dummyName = prompt("আপোনাৰ সম্পূৰ্ণ নাম লিখক (Google Account Name):", "ৰাহুল শইকীয়া");
  if (!dummyName) return;
  const dummyEmail = prompt("আপোনাৰ ইমেইল লিখক (Google Email):", "rahul.saikia@gmail.com");
  if (!dummyEmail) return;

  const uid = 'usr_' + Math.random().toString(36).substring(2, 9);
  localStorage.setItem('axomganit_user_id', uid);
  currentUserId = uid;

  const res = await fetch(getApiEndpoint('/api/user/profile'), {
    headers: {
      'x-user-id': uid,
      'x-user-email': dummyEmail,
      'x-user-name': dummyName
    }
  });
  if (res.ok) {
    const data = await res.json();
    currentUserProfile = data.profile;
    renderUserAuthUI(currentUserProfile);
    alert(`নমস্কাৰ ${dummyName}! আপোনাৰ একাউণ্ট সফলতাৰে সংলগ্ন হ'ল।`);
  }
});

authLogoutBtn.addEventListener('click', async () => {
  if (confirm('আপুনি সঁচাকৈয়ে একাউণ্টৰ পৰা লগ-আউট কৰিব বিচাৰেনে?')) {
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    localStorage.removeItem('axomganit_user_id');
    currentUserId = '';
    currentUserProfile = null;
    fetchUserProfile();
    alert('সফলভাৱে লগ-আউট কৰা হ’ল।');
  }
});

// Load profile and initialize Supabase on startup
fetchUserProfile();
initSupabaseClient();

// -------------------------------------------------------------
// Interactive Image Cropper Management
// -------------------------------------------------------------
function openCropper(imageSrc) {
  imageToCrop.src = imageSrc;
  cropperModal.classList.add('active');

  // Destroy previous instance if any
  if (cropperInstance) {
    cropperInstance.destroy();
    cropperInstance = null;
  }

  // Initialize Cropper when image loads in DOM
  const initCropper = () => {
    cropperInstance = new Cropper(imageToCrop, {
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 0.88,
      restore: false,
      guides: true,
      center: true,
      highlight: true,
      cropBoxMovable: true,
      cropBoxResizable: true,
      toggleDragModeOnDblclick: false,
      responsive: true
    });
    imageToCrop.removeEventListener('load', initCropper);
  };

  if (imageToCrop.complete) {
    initCropper();
  } else {
    imageToCrop.addEventListener('load', initCropper);
  }
}

function closeCropperModal() {
  cropperModal.classList.remove('active');
  if (cropperInstance) {
    cropperInstance.destroy();
    cropperInstance = null;
  }
}

closeCropModalBtn.addEventListener('click', closeCropperModal);
cropperModal.addEventListener('click', (e) => {
  if (e.target === cropperModal) closeCropperModal();
});

rotateCropBtn.addEventListener('click', () => {
  if (cropperInstance) cropperInstance.rotate(90);
});

resetCropBtn.addEventListener('click', () => {
  if (cropperInstance) cropperInstance.reset();
});

cancelCropBtn.addEventListener('click', () => {
  // Keep original uncropped image
  selectedImageBase64 = originalRawImage;
  imagePreviewThumb.src = originalRawImage;
  imagePreviewBar.style.display = 'flex';
  closeCropperModal();
  chatInput.placeholder = "প্ৰশ্ন লিখক বা পোনপটীয়াকৈ 'পঠিয়াওক' টিপক";
  chatInput.focus();
});

applyCropBtn.addEventListener('click', () => {
  if (!cropperInstance) return;
  const canvas = cropperInstance.getCroppedCanvas({
    maxWidth: 2048,
    maxHeight: 2048,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high'
  });

  if (canvas) {
    selectedImageBase64 = canvas.toDataURL(selectedImageMime, 0.95);
    imagePreviewThumb.src = selectedImageBase64;
    imagePreviewBar.style.display = 'flex';
    closeCropperModal();
    chatInput.placeholder = "প্ৰশ্নটো ক্ৰপ কৰা হ'ল! প্ৰশ্ন লিখক বা পোনপটীয়াকৈ 'পঠিয়াওক' টিপক";
    chatInput.focus();
  }
});

if (openRecropBtn) {
  openRecropBtn.addEventListener('click', () => {
    if (originalRawImage) openCropper(originalRawImage);
  });
}

imagePreviewThumb.addEventListener('click', () => {
  if (originalRawImage) openCropper(originalRawImage);
});

// Photo / Camera Upload Management
cameraBtn.addEventListener('click', () => photoInput.click());

photoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  selectedImageMime = file.type || 'image/jpeg';
  const reader = new FileReader();
  reader.onload = (event) => {
    originalRawImage = event.target.result;
    selectedImageBase64 = originalRawImage;
    imagePreviewThumb.src = originalRawImage;
    imagePreviewName.textContent = file.name || "প্ৰশ্নৰ ছবি";
    openCropper(originalRawImage);
  };
  reader.readAsDataURL(file);
});

removeImgBtn.addEventListener('click', () => {
  clearAttachedImage();
});

function clearAttachedImage() {
  selectedImageBase64 = null;
  originalRawImage = null;
  photoInput.value = '';
  imagePreviewBar.style.display = 'none';
  chatInput.placeholder = "প্ৰশ্ন লিখক বা ছবি আপলোড কৰক — যেনে: '2x^2 + 5x - 3 = 0' বা ADRE লাভ-লোকচান...";
}

// Virtual Math Keypad
mathKeypad.addEventListener('click', (e) => {
  const btn = e.target.closest('.key-chip');
  if (!btn) return;
  const insertText = btn.getAttribute('data-insert');
  if (!insertText) return;

  const start = chatInput.selectionStart;
  const end = chatInput.selectionEnd;
  const val = chatInput.value;
  chatInput.value = val.substring(0, start) + insertText + val.substring(end);
  chatInput.focus();
  const nextPos = start + insertText.length;
  chatInput.setSelectionRange(nextPos, nextPos);
  updateClearBtn();
});

// Clear input button
function updateClearBtn() {
  clearInputBtn.style.display = chatInput.value ? 'block' : 'none';
}
chatInput.addEventListener('input', updateClearBtn);
clearInputBtn.addEventListener('click', () => {
  chatInput.value = '';
  updateClearBtn();
  chatInput.focus();
});

chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleSend();
});
sendBtn.addEventListener('click', handleSend);

// -------------------------------------------------------------
// Voice Speech-to-Text Input Controller (AI 16kHz WAV + WebSpeech Fallback)
// -------------------------------------------------------------
const micBtn = document.getElementById('micBtn');
const voiceStatusBanner = document.getElementById('voiceStatusBanner');

function normalizeSpokenMath(transcript) {
  let text = transcript;
  text = text.replace(/\b(প্লাছ|প্লাস|plus)\b/gi, '+');
  text = text.replace(/\b(মাইনাস|বিয়োগ|বিয়োগ|minus)\b/gi, '-');
  text = text.replace(/\b(পূৰণ|পূৰন|গুণ|গুন|into|times|multiplied by)\b/gi, '×');
  text = text.replace(/\b(হৰণ|হৰন|ভাগ|divided by)\b/gi, '÷');
  text = text.replace(/\b(বৰ্গ|স্কুৱাৰ|স্কোৱাৰ|squared|square)\b/gi, '²');
  text = text.replace(/\b(ঘন|কিউব|cubed|cube)\b/gi, '³');
  text = text.replace(/\b(সমান|ইকুৱেল|equals to|equal to|equals)\b/gi, '=');
  text = text.replace(/\b(ৰূট|বৰ্গমূল|বৰ্গমুল|square root of|root)\b/gi, '√');
  text = text.replace(/\b(পাই|pi)\b/gi, 'π');
  text = text.replace(/\b(ডিগ্ৰী|ডিগ্রী|degrees|degree)\b/gi, '°');
  return text;
}

let audioCtx = null;
let audioStream = null;
let audioProcessorNode = null;
let audioPcmSamples = [];
let isVoiceRecording = false;
let voiceUiSafetyTimeout = null;

function setVoiceBanner(html, autoDismissSec = 10) {
  if (voiceStatusBanner) {
    voiceStatusBanner.classList.add('active');
    voiceStatusBanner.innerHTML = html;
  }
  if (voiceUiSafetyTimeout) clearTimeout(voiceUiSafetyTimeout);
  if (autoDismissSec > 0) {
    voiceUiSafetyTimeout = setTimeout(() => {
      stopVoiceUi();
    }, autoDismissSec * 1000);
  }
}

function stopVoiceUi() {
  if (voiceUiSafetyTimeout) {
    clearTimeout(voiceUiSafetyTimeout);
    voiceUiSafetyTimeout = null;
  }
  isVoiceRecording = false;
  if (micBtn) {
    micBtn.classList.remove('recording');
    micBtn.title = "মাত মাতি প্ৰশ্ন সোধক (Voice Input)";
  }
  if (voiceStatusBanner) {
    voiceStatusBanner.classList.remove('active');
  }
}

// Convert Blob to Base64 with safety timeout
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const timer = setTimeout(() => reject(new Error("অডিঅ’ প্ৰক্ৰিয়াকৰণত সময় উকলি গ’ল।")), 4000);
    reader.onload = () => {
      clearTimeout(timer);
      resolve(reader.result);
    };
    reader.onerror = (e) => {
      clearTimeout(timer);
      reject(e);
    };
    reader.readAsDataURL(blob);
  });
}

// AudioContext-based 16kHz PCM Recording (100% compatible with Gemini Native Audio)
async function startPcmWavRecording() {
  try {
    audioPcmSamples = [];
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      startBrowserWebSpeech();
      return;
    }

    audioCtx = new AudioContextClass({ sampleRate: 16000 });
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    audioStream = await navigator.mediaDevices.getUserMedia({ 
      audio: { 
        channelCount: 1, 
        sampleRate: 16000, 
        echoCancellation: true, 
        noiseSuppression: true 
      } 
    });
    
    const source = audioCtx.createMediaStreamSource(audioStream);
    audioProcessorNode = audioCtx.createScriptProcessor(4096, 1, 1);
    
    audioProcessorNode.onaudioprocess = (e) => {
      if (!isVoiceRecording) return;
      const input = e.inputBuffer.getChannelData(0);
      for (let i = 0; i < input.length; i++) {
        const s = Math.max(-1, Math.min(1, input[i]));
        audioPcmSamples.push(s < 0 ? s * 0x8000 : s * 0x7FFF);
      }
    };
    
    source.connect(audioProcessorNode);
    audioProcessorNode.connect(audioCtx.destination);
    
    isVoiceRecording = true;
    micBtn.classList.add('recording');
    micBtn.title = "ৰেকৰ্ডিং সমাপ্ত কৰিবলৈ ক্লিক কৰক";
    setVoiceBanner('<span>🎙️</span> <span>শুনি আছোঁ... আপোনাৰ প্ৰশ্নটো কওক (শেষ হ’লে পুনৰ ক্লিক কৰক)</span>', 45);
  } catch (err) {
    console.warn("AudioContext microphone error or not allowed:", err);
    startBrowserWebSpeech();
  }
}

async function stopPcmWavRecordingAndTranscribe() {
  try {
    isVoiceRecording = false;
    if (micBtn) micBtn.classList.remove('recording');

    if (audioProcessorNode) {
      try { audioProcessorNode.disconnect(); } catch(e) {}
      audioProcessorNode = null;
    }
    if (audioStream) {
      try { audioStream.getTracks().forEach(t => t.stop()); } catch(e) {}
      audioStream = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch(e) {}
      audioCtx = null;
    }

    // Set non-hanging processing banner (auto-dismisses after 10s max if anything ever stalls)
    setVoiceBanner('<span>⏳</span> <span>AI য়ে অসমীয়া মাত বিশ্লেষণ কৰি আছে...</span>', 10);

    // Minimum ~0.4s audio check (6400 samples at 16kHz)
    if (!audioPcmSamples || audioPcmSamples.length < 6400) {
      stopVoiceUi();
      appendBotMessage("⚠️ অতি কম সময়ৰ অডিঅ’। অনুগ্ৰহ কৰি কমেও ২-৩ ছেকেণ্ড স্পষ্টকৈ কওক।");
      return;
    }

    const wavBlob = encodePcmToWav(audioPcmSamples, 16000);
    await sendWavToGeminiTranscribe(wavBlob);
  } catch (err) {
    console.error("stopPcmWavRecordingAndTranscribe error:", err);
    appendBotMessage(`⚠️ মাত বিশ্লেষণত সমস্যা হৈছে: ${err.message || err}`);
  } finally {
    // 100% GUARANTEED: Banner is never left active
    stopVoiceUi();
  }
}

// Convert PCM Samples to standard 16-bit Mono WAV format
function encodePcmToWav(samples, sampleRate = 16000) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  function writeString(offset, str) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);          // Subchunk1Size (16 for PCM)
  view.setUint16(20, 1, true);           // AudioFormat (1 = PCM)
  view.setUint16(22, 1, true);           // NumChannels (1 = mono)
  view.setUint32(24, sampleRate, true);  // SampleRate
  view.setUint32(28, sampleRate * 2, true); // ByteRate (SampleRate * NumChannels * BitsPerSample/8)
  view.setUint16(32, 2, true);           // BlockAlign (NumChannels * BitsPerSample/8)
  view.setUint16(34, 16, true);          // BitsPerSample (16 bits)
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    view.setInt16(offset, samples[i], true);
  }

  return new Blob([view], { type: 'audio/wav' });
}

// Client-side Direct Gemini Voice Transcribe Fallback (for GitHub Pages / direct key)
async function transcribeDirectClientGemini(base64Audio) {
  if (!userApiKey) {
    throw new Error("চাৰ্ভাৰ উপলব্ধ নহয় আৰু ছেটিংছত কোনো API Key নাই।");
  }

  const cleanBase64 = base64Audio.replace(/^data:audio\/[^;]+;base64,/, '');
  const targetLangDesc = (currentLang === 'en')
    ? "Transcribe the audio accurately in English with mathematical notation."
    : (currentLang === 'bilingual')
    ? "Transcribe the audio in Assamese script with key mathematical terms or notations in standard symbols."
    : "Transcribe the audio accurately into native Assamese script (অসমীয়া লিপি).";

  const requestBody = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `You are Axomগণিত AI's state-of-the-art Speech Recognition engine for Assamese & Mathematics.\n${targetLangDesc}\nGuidelines:\n1. Output ONLY the transcribed mathematical question or problem statement.\n2. Convert spoken math keywords into standard symbols (+, -, ×, ÷, ², ³, ^, =, √).\n3. Do NOT include any filler, greeting, quotation marks, or conversational notes. Output strictly the transcribed text.`
          },
          {
            inlineData: {
              mimeType: 'audio/wav',
              data: cleanBase64
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 500
    }
  };

  const clientModels = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.6-flash'];
  let lastErr = null;

  for (const model of clientModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${userApiKey}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      if (resp.ok) {
        const data = await resp.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text.trim();
      } else {
        const errData = await resp.json().catch(() => ({}));
        lastErr = new Error(errData?.error?.message || `HTTP ${resp.status}`);
      }
    } catch (e) {
      lastErr = e;
    }
  }

  throw lastErr || new Error("সকলো AI মডেলে সঁহাৰি দিবলৈ ব্যৰ্থ হৈছে।");
}

// Send WAV to Backend or Direct Gemini with strict non-hanging timeout
async function sendWavToGeminiTranscribe(wavBlob) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9000); // 9-second network safety timeout

  try {
    const base64Audio = await blobToBase64(wavBlob);
    let transcription = null;

    // Try backend endpoint first
    try {
      const endpoint = getApiEndpoint('/api/voice-transcribe');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64Audio,
          mimeType: 'audio/wav',
          lang: currentLang,
          userApiKey: userApiKey
        }),
        signal: controller.signal
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data && data.transcription) {
          transcription = data.transcription;
        }
      }
    } catch (backendErr) {
      console.warn("Backend voice-transcribe unavailable or errored:", backendErr);
    }

    clearTimeout(timeoutId);

    // Fallback to client-side direct Gemini if backend failed and userApiKey exists
    if (!transcription && userApiKey) {
      try {
        transcription = await transcribeDirectClientGemini(base64Audio);
      } catch (clientErr) {
        console.warn("Client-side direct transcribe also failed:", clientErr);
      }
    }

    if (transcription) {
      const normalized = normalizeSpokenMath(transcription);
      chatInput.value = normalized;
      updateClearBtn();
      chatInput.focus();
    } else {
      appendBotMessage("⚠️ কোনো স্পষ্ট কথা চিনাক্ত নহ'ল। অনুগ্ৰহ কৰি মাইক্ৰ'ফনৰ ওচৰৰ পৰা স্পষ্টকৈ কওক বা টাইপ কৰক।");
    }
  } catch (err) {
    clearTimeout(timeoutId);
    console.error("Gemini voice transcription error:", err);
    if (err.name === 'AbortError') {
      appendBotMessage("⚠️ সঁহাৰি দিবলৈ অধিক সময় ল’লে। অনুগ্ৰহ কৰি পুনৰ কওক।");
    } else {
      appendBotMessage(`⚠️ কণ্ঠস্বৰ বিশ্লেষণত সমস্যা হৈছে: ${err.message || err}`);
    }
  } finally {
    stopVoiceUi();
  }
}

// Browser Web Speech API (Secondary local fallback)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let browserRecognition = null;

function startBrowserWebSpeech() {
  if (!SpeechRecognition) {
    appendBotMessage("ℹ️ আপোনাৰ ব্ৰাউজাৰত মাইক্ৰ’ফন বা Web Speech সমৰ্থন নাই। অনুগ্ৰহ কৰি Google Chrome ব্যৱহাৰ কৰক।");
    stopVoiceUi();
    return;
  }

  if (!browserRecognition) {
    browserRecognition = new SpeechRecognition();
    browserRecognition.continuous = false;
    browserRecognition.interimResults = true;

    browserRecognition.onstart = () => {
      isVoiceRecording = true;
      if (micBtn) micBtn.classList.add('recording');
      if (voiceStatusBanner) {
        voiceStatusBanner.classList.add('active');
        voiceStatusBanner.innerHTML = '<span>🎙️</span> <span>ব্ৰাউজাৰে শুনি আছে... কওক...</span>';
      }
    };

    browserRecognition.onresult = (event) => {
      let currentSpoken = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        currentSpoken += event.results[i][0].transcript;
      }
      if (currentSpoken) {
        chatInput.value = normalizeSpokenMath(currentSpoken);
        updateClearBtn();
      }
    };

    browserRecognition.onerror = (e) => {
      console.warn("Browser SpeechRecognition error:", e.error);
      stopVoiceUi();
    };

    browserRecognition.onend = () => {
      stopVoiceUi();
      chatInput.focus();
    };
  }

  browserRecognition.lang = (currentLang === 'en') ? 'en-IN' : 'as-IN';
  try {
    browserRecognition.start();
  } catch(e) {
    console.warn("browserRecognition start error:", e);
    stopVoiceUi();
  }
}

if (micBtn) {
  micBtn.addEventListener('click', () => {
    if (isVoiceRecording) {
      if (audioCtx) {
        stopPcmWavRecordingAndTranscribe();
      } else if (browserRecognition) {
        try { browserRecognition.stop(); } catch(e) {}
        stopVoiceUi();
      }
    } else {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext)) {
        startPcmWavRecording();
      } else {
        startBrowserWebSpeech();
      }
    }
  });
}

// -------------------------------------------------------------
// Curated Examples & PYQ Bank
// -------------------------------------------------------------
const schoolExamples = [
  { label: "দ্বিঘাত সমীকৰণ", query: "2x^2 + 5x - 3 = 0 সমাধান কৰক" },
  { label: "দ্বিঘাত (অসমীয়া সংখ্যা)", query: "২x^২ + ৩x - ৫ = ০" },
  { label: "ৰৈখিক সমীকৰণ", query: "3x - 9 = 12 সমাধান" },
  { label: "ভগ্নাংশৰ যোগ", query: "2/3 + 4/5" },
  { label: "অৱকলন (Derivative)", query: "derivative of x^3 + 4x^2 - 5" },
  { label: "অনুকলন (Integral)", query: "∫ x^2 dx" },
  { label: "ত্ৰিকোণমিতি", query: "sin(30°) + cos(60°)" },
  { label: "বৃত্তৰ কালি", query: "বৃত্ত ক্ষেত্ৰফল ব্যাসাৰ্ধ 7" }
];

const competitivePYQs = [
  { label: "ADRE লাভ-লোকচান", query: "এজন মানুহে এটা বস্তু ₹৪৫০ টকাত বিক্ৰী কৰি ১০% লোকচান ভৰিলে। ২০% লাভ কৰিবলৈ তেওঁ কিমানত বিক্ৰী কৰিব লাগিব?" },
  { label: "ADRE সময় আৰু কাম", query: "A-ই এটা কাম ১২ দিনত আৰু B-ই ১৮ দিনত কৰিব পাৰে। দুয়োজনে একেলগে কামটো কৰিলে কিমান দিন লাগিব?" },
  { label: "অনুপাত ট্ৰিক", query: "A:B = 2:3 আৰু B:C = 4:5 হ'লে A:B:C কিমান?" },
  { label: "শতাংশ নিৰ্ণয়", query: "500 টকাৰ 15% কিমান?" },
  { label: "চক্ৰবৃদ্ধি সূত", query: "₹১০০০ টকাৰ ১০% বছৰি হাৰত ২ বছৰৰ চক্ৰবৃদ্ধি সূত কিমান?" }
];

function renderExampleChips() {
  exampleSlider.innerHTML = '';
  const list = currentMode === 'school' ? schoolExamples : competitivePYQs;
  list.forEach(ex => {
    const btn = document.createElement('button');
    btn.className = 'example-chip' + (currentMode === 'competitive' ? ' pyq-chip' : '');
    btn.innerHTML = `<span>${currentMode === 'school' ? '💡' : '⚡'}</span> ${ex.label}`;
    btn.onclick = () => {
      chatInput.value = ex.query;
      chatInput.focus();
      handleSend();
    };
    exampleSlider.appendChild(btn);
  });
}
renderExampleChips();

// -------------------------------------------------------------
// Assamese Numeral & Text Normalization
// -------------------------------------------------------------
const assamToEngMap = { '০':'0', '১':'1', '২':'2', '৩':'3', '৪':'4', '৫':'5', '৬':'6', '৭':'7', '৮':'8', '৯':'9' };
const engToAssamMap = { '0':'০', '1':'১', '2':'২', '3':'৩', '4':'৪', '5':'৫', '6':'৬', '7':'৭', '8':'৮', '9':'৯' };

function normalizeAssameseNumerals(str) {
  return String(str).replace(/[০-৯]/g, ch => assamToEngMap[ch]);
}

function toAssameseDigits(str) {
  return String(str).replace(/[0-9]/g, ch => engToAssamMap[ch]);
}

function getTimeString() {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  return str.replace(/[&<>'"]/g, tag => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[tag] || tag));
}

function renderMathInElementSafely(el) {
  if (window.renderMathInElement) {
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\[', right: '\\]', display: true },
          { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false
      });
    } catch(err) {
      console.error("KaTeX rendering error:", err);
    }
  }
}

function formatStandardMarkdown(src) {
  if (!src) return '';
  // 1. First escape raw HTML characters from source to prevent XSS injection
  let text = escapeHtml(src);

  // 2. Format bold markdown
  text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Format step boxes
  text = text.replace(/\[ধাপ\s*(\d+)\]:\s*(.*?)(?=(\[ধাপ|$))/gs, (match, stepNum, content) => {
    return `<div class="step-card"><span class="step-badge">ধাপ ${toAssameseDigits(stepNum)}</span><div>${content.trim()}</div></div>`;
  });

  // Format competitive trick boxes
  text = text.replace(/(\*\*পদ্ধতি|\*\*চৰ্টকাট|\*\*ট্ৰিক)(.*?)(?=(\*\*গণনা|\*\*সঠিক|$))/gs, (match) => {
    return `<div class="shortcut-card"><span class="shortcut-badge">⚡ পৰীক্ষাৰ চৰ্টকাট পদ্ধতি</span><div>${match}</div></div>`;
  });

  text = text.replace(/\n\n/g, '<br/><br/>').replace(/\n/g, '<br/>');

  // 3. Strict DOMPurify sanitation if available
  if (typeof DOMPurify !== 'undefined' && DOMPurify.sanitize) {
    return DOMPurify.sanitize(text, {
      ADD_TAGS: ['span', 'div', 'strong', 'br'],
      ADD_ATTR: ['class', 'style']
    });
  }

  return text;
}

// Global Socratic Progressive Disclosure Handler
window.revealSocraticStep = function(id, step) {
  const container = document.getElementById('socratic_' + id);
  if (!container) return;
  const tracker = document.getElementById('tracker_' + id);
  const hint2 = document.getElementById('hint2_' + id);
  const hintFull = document.getElementById('hintFull_' + id);
  const actions = document.getElementById('actions_' + id);

  if (step === 2) {
    if (hint2) {
      hint2.style.display = 'block';
      renderMathInElementSafely(hint2);
    }
    if (tracker) tracker.textContent = 'ধাপ ২ / ৩';
    if (actions) {
      actions.innerHTML = `
        <button type="button" class="btn-reveal-full" onclick="window.revealSocraticStep('${id}', 3)">
          <span>🎯</span> সম্পূৰ্ণ সমাধান চাওক (View Full Solution)
        </button>
      `;
    }
  } else if (step === 3) {
    if (hintFull) {
      hintFull.style.display = 'block';
      renderMathInElementSafely(hintFull);
    }
    if (tracker) tracker.textContent = 'সম্পূৰ্ণ হ\'ল ✓';
    if (actions) {
      actions.innerHTML = `
        <div style="font-size:0.75rem; color:#10b981; font-weight:700; text-align:center; padding:4px;">
          ✓ সম্পূৰ্ণ সমাধান প্ৰদৰ্শিত হৈছে
        </div>
      `;
    }
  }
};

function parseMarkdownToHtml(src) {
  let text = src;

  // 1. Socratic Hint Mode Parsing (:::HINT_1::: ... :::HINT_2::: ... :::FULL_SOLUTION:::)
  if (text.includes(':::HINT_1:::') && text.includes(':::FULL_SOLUTION:::')) {
    const socraticId = 'soc_' + Math.random().toString(36).substring(2, 9);
    let hint1 = '';
    let hint2 = '';
    let full = '';

    const p1 = text.indexOf(':::HINT_1:::');
    const p2 = text.indexOf(':::HINT_2:::');
    const p3 = text.indexOf(':::FULL_SOLUTION:::');

    if (p2 !== -1 && p3 !== -1) {
      hint1 = text.substring(p1 + 12, p2).trim();
      hint2 = text.substring(p2 + 12, p3).trim();
      full = text.substring(p3 + 19).trim();
    } else if (p3 !== -1) {
      hint1 = text.substring(p1 + 12, p3).trim();
      full = text.substring(p3 + 19).trim();
    }

    const preContent = text.substring(0, p1).trim();

    return `
      ${preContent ? `<div>${formatStandardMarkdown(preContent)}</div>` : ''}
      <div class="socratic-hint-container" id="socratic_${socraticId}">
        <div class="socratic-header-bar">
          <div class="socratic-header-title"><span>💡</span> বাধা ভঙা সংকেত মোড (Socratic Hints)</div>
          <div class="socratic-stage-tracker" id="tracker_${socraticId}">ধাপ ১ / ৩</div>
        </div>
        <div class="socratic-step-box step-1">
          ${formatStandardMarkdown(hint1)}
        </div>
        ${hint2 ? `
        <div class="socratic-step-box step-2" id="hint2_${socraticId}" style="display:none;">
          ${formatStandardMarkdown(hint2)}
        </div>` : ''}
        <div class="socratic-step-box step-full" id="hintFull_${socraticId}" style="display:none;">
          ${formatStandardMarkdown(full)}
        </div>
        <div class="socratic-actions-bar" id="actions_${socraticId}">
          <button type="button" class="btn-reveal-hint" onclick="window.revealSocraticStep('${socraticId}', ${hint2 ? 2 : 3})">
            <span>🔓</span> ${hint2 ? 'পৰৱৰ্তী সংকেত খোলক (সংকেত ২)' : 'সম্পূৰ্ণ সমাধান চাওক'}
          </button>
        </div>
      </div>
    `;
  }

  // 2. Option Elimination Breakdown (:::ELIMINATION_BREAKDOWN::: ... :::END_ELIMINATION:::)
  if (text.includes(':::ELIMINATION_BREAKDOWN:::')) {
    text = text.replace(/:::ELIMINATION_BREAKDOWN:::(.*?):::END_ELIMINATION:::/gs, (match, content) => {
      return `
        <div class="elimination-card">
          <div class="elimination-header">
            <div class="elimination-title"><span>⚡</span> ৩০-ছেকেণ্ড অপচন এলিমিনেশ্বন কৌশল</div>
            <span class="elimination-badge">ADRE / APSC Trick</span>
          </div>
          <div class="elimination-content">${formatStandardMarkdown(content.trim())}</div>
        </div>
      `;
    });
  }

  return formatStandardMarkdown(text);
}

function appendUserMessage(text, imageBase64 = null) {
  const group = document.createElement('div');
  group.className = 'msg-group user-group';
  
  let imgHtml = '';
  if (imageBase64) {
    imgHtml = `<img src="${imageBase64}" class="user-uploaded-img" alt="প্ৰশ্নৰ ছবি" />`;
  }

  group.innerHTML = `
    <div class="msg-content-wrapper">
      <div class="msg-bubble user-bubble">
        ${imgHtml}
        ${text ? `<div>${escapeHtml(text)}</div>` : ''}
      </div>
      <div class="msg-time">${getTimeString()}</div>
    </div>
  `;
  chatBox.appendChild(group);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function appendBotMessage(markdownOrHtml, meta = {}) {
  const group = document.createElement('div');
  group.className = 'msg-group';
  
  const formattedHtml = parseMarkdownToHtml(markdownOrHtml);
  const avatarClass = currentMode === 'competitive' ? 'bot-avatar competitive' : 'bot-avatar';
  const avatarIcon = currentMode === 'competitive' ? '⚡' : 'অগ';

  const isSol = !!(meta && meta.isSolution);
  let notebookEntryId = null;
  if (isSol) {
    notebookEntryId = saveSolutionToNotebook(
      meta.query || "গণিত সমাধান",
      markdownOrHtml,
      formattedHtml,
      meta.mode || currentMode,
      meta.lang || currentLang
    );
    updateDailyStreak();
  }

  const hasGraphableEquation = /(x\^2|x²|x\^3|x³|y\s*=|f\(x\)|sin|cos|tan|দ্বিঘাত|সমীকৰণ|quadratic|parabola|straight line|লেখচিত্ৰ)/i.test(markdownOrHtml + ' ' + (meta.query || ''));

  const bookmarkBtnHtml = isSol ? `
    <button class="action-btn bookmark-btn" data-notebook-id="${notebookEntryId}" title="প্ৰশ্ন বহীত সংৰক্ষণ বা গুৰুত্বপূৰ্ণ চিহ্নিত কৰক">
      <span>⭐</span> সংৰক্ষণ
    </button>
  ` : '';

  const practiceBtnHtml = isSol ? `
    <button class="action-btn practice-btn" title="অনুশীলনৰ বাবে একে ধৰণৰ ৩ টা নতুন প্ৰশ্ন সংকেত আৰু উত্তৰৰ সৈতে চাওক">
      <span>🎯</span> অনুৰূপ ৩ টা প্ৰশ্ন
    </button>
  ` : '';

  const graphBtnHtml = hasGraphableEquation ? `
    <button class="action-btn graph-btn" title="এই সমীকৰণৰ 2D লেখচিত্ৰ (Graph) চাওক">
      <span>📊</span> লেখচিত্ৰ চাওক
    </button>
  ` : '';

  group.innerHTML = `
    <div class="msg-avatar ${avatarClass}">${avatarIcon}</div>
    <div class="msg-content-wrapper">
      <div class="msg-bubble bot-bubble">
        <div class="msg-text-content">${formattedHtml}</div>
        <div class="bubble-actions">
          <button class="action-btn copy-btn" title="কপি কৰক">
            <span>📋</span> কপি
          </button>
          <button class="action-btn pdf-btn" title="PDF ৰূপে সংৰক্ষণ বা প্ৰিণ্ট কৰক">
            <span>📥</span> PDF
          </button>
          <button class="action-btn whatsapp-btn" title="WhatsApp-ত চেয়াৰ কৰক">
            <span>💬</span> WhatsApp
          </button>
          <button class="action-btn tts-btn" title="সমাধানটো অসমীয়াত পঢ়ি শুনাওক (Listen to Solution)">
            <span>🔊</span> শুনক
          </button>
          ${bookmarkBtnHtml}
          ${practiceBtnHtml}
          ${graphBtnHtml}
        </div>
      </div>
      <div class="msg-time">${getTimeString()}</div>
    </div>
  `;

  const copyBtn = group.querySelector('.copy-btn');
  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(markdownOrHtml.replace(/\$\$/g, '').replace(/\$/g, ''));
    copyBtn.innerHTML = `<span>✓</span> কপি হ'ল`;
    setTimeout(() => { copyBtn.innerHTML = `<span>📋</span> কপি`; }, 2000);
  });

  const pdfBtn = group.querySelector('.pdf-btn');
  pdfBtn.addEventListener('click', () => {
    exportSolutionToPdf(markdownOrHtml, formattedHtml, currentMode, currentLang);
  });

  const whatsappBtn = group.querySelector('.whatsapp-btn');
  whatsappBtn.addEventListener('click', () => {
    shareSolutionOnWhatsapp(markdownOrHtml);
  });

  const ttsBtn = group.querySelector('.tts-btn');
  if (ttsBtn) {
    ttsBtn.addEventListener('click', () => {
      toggleSpeechSynthesis(markdownOrHtml, ttsBtn);
    });
  }

  if (isSol && notebookEntryId) {
    const bookmarkBtn = group.querySelector('.bookmark-btn');
    if (bookmarkBtn) {
      bookmarkBtn.addEventListener('click', () => {
        const isStarred = toggleBookmark(notebookEntryId);
        if (isStarred) {
          bookmarkBtn.classList.add('active');
          bookmarkBtn.innerHTML = `<span>⭐</span> সংৰক্ষিত`;
        } else {
          bookmarkBtn.classList.remove('active');
          bookmarkBtn.innerHTML = `<span>⭐</span> সংৰক্ষণ`;
        }
      });
    }
  }

  if (isSol) {
    const practiceBtn = group.querySelector('.practice-btn');
    if (practiceBtn) {
      practiceBtn.addEventListener('click', () => {
        practiceBtn.disabled = true;
        practiceBtn.innerHTML = `<span>⏳</span> প্ৰশ্ন প্ৰস্তুত হৈছে...`;
        generateSimilarPracticeProblems(meta.query || "পূৰ্বৰ গণিত সমস্যা", markdownOrHtml);
      });
    }
  }

  const graphBtn = group.querySelector('.graph-btn');
  if (graphBtn) {
    graphBtn.addEventListener('click', () => {
      openGraphStudioWithContext(meta.query || "", markdownOrHtml);
    });
  }

  chatBox.appendChild(group);
  renderMathInElementSafely(group);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// PDF Export Worksheet Builder
function exportSolutionToPdf(solutionText, solutionHtml, mode, lang) {
  const printWindow = window.open('', '_blank', 'width=850,height=900');
  if (!printWindow) {
    window.print();
    return;
  }

  const examType = mode === 'competitive' ? 'ADRE / APSC প্ৰতিযোগিতামূলক পৰীক্ষা' : 'SEBA / AHSEC অসম বোৰ্ড পৰীক্ষা';
  const currentDate = new Date().toLocaleDateString('as-IN', { year: 'numeric', month: 'long', day: 'numeric' });

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="as">
    <head>
      <meta charset="UTF-8">
      <title>Axomগণিত সমাধান পত্ৰিকা - PDF</title>
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          margin: 36px;
          color: #1e293b;
          line-height: 1.6;
        }
        .header {
          border-bottom: 2px solid #2563eb;
          padding-bottom: 12px;
          margin-bottom: 24px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .brand {
          font-size: 22px;
          font-weight: 700;
          color: #1d4ed8;
        }
        .meta {
          font-size: 13px;
          color: #64748b;
          text-align: right;
        }
        .solution-body {
          font-size: 15px;
        }
        .step-card {
          background: #f1f5f9;
          border-left: 4px solid #2563eb;
          padding: 10px 14px;
          border-radius: 6px;
          margin: 12px 0;
        }
        .step-badge {
          background: #2563eb;
          color: white;
          padding: 2px 8px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: 600;
          display: inline-block;
          margin-bottom: 6px;
        }
        .footer {
          margin-top: 40px;
          border-top: 1px solid #e2e8f0;
          padding-top: 12px;
          font-size: 12px;
          color: #94a3b8;
          display: flex;
          justify-content: space-between;
        }
        @media print {
          @page { margin: 15mm; }
        }
      </style>
      <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"><\/script>
      <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"><\/script>
    </head>
    <body>
      <div class="header">
        <div>
          <div class="brand">Axomগণিত Pro</div>
          <div style="font-size:13px; color:#475569;">অসমীয়া গণিত সমাধান পত্ৰিকা (${examType})</div>
        </div>
        <div class="meta">
          <div>তাৰিখ: ${currentDate}</div>
          <div>axomganit-chatbot.vercel.app</div>
        </div>
      </div>
      <div class="solution-body">
        ${solutionHtml}
      </div>
      <div class="footer">
        <div>প্ৰস্তুত কৰা হৈছে Axomগণিত AI দ্বাৰা</div>
        <div>Assam's #1 AI Mathematics Assistant for Std 1-12 & ADRE/APSC</div>
      </div>
      <script>
        window.onload = function() {
          if (window.renderMathInElement) {
            window.renderMathInElement(document.body, {
              delimiters: [
                { left: '$$', right: '$$', display: true },
                { left: '$', right: '$', display: false }
              ],
              throwOnError: false
            });
          }
          setTimeout(() => { window.print(); }, 400);
        };
      <\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

// WhatsApp Share Formatter
function shareSolutionOnWhatsapp(markdownText) {
  let cleanText = markdownText.replace(/\$\$/g, '').replace(/\$/g, '');
  const message = `*Axomগণিত Pro — গণিত সমাধান*\n\n${cleanText}\n\n---\n📲 বিনামূলীয়াকৈ গণিত সমাধান আৰু চৰ্টকাট ট্ৰিক চাওক:\nhttps://axomganit-chatbot.vercel.app`;
  const shareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  window.open(shareUrl, '_blank');
}

function appendTypingIndicator() {
  const id = 'typing_' + Date.now();
  const group = document.createElement('div');
  group.className = 'msg-group';
  group.id = id;
  const avatarClass = currentMode === 'competitive' ? 'bot-avatar competitive' : 'bot-avatar';
  const avatarIcon = currentMode === 'competitive' ? '⚡' : 'অগ';
  group.innerHTML = `
    <div class="msg-avatar ${avatarClass}">${avatarIcon}</div>
    <div class="msg-content-wrapper">
      <div class="msg-bubble bot-bubble">
        <div class="typing-indicator">
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
        </div>
      </div>
    </div>
  `;
  chatBox.appendChild(group);
  chatBox.scrollTop = chatBox.scrollHeight;
  return id;
}

function removeTypingIndicator(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

// -------------------------------------------------------------
// Solver Network Calls (Backend API + Direct Fallback)
// -------------------------------------------------------------
function getApiEndpoint(path) {
  if (backendApiUrl) {
    return backendApiUrl.replace(/\/+$/, '') + path;
  }
  if (window.location.hostname.includes('github.io') || window.location.protocol === 'file:') {
    return 'https://axomganit-chatbot.vercel.app' + path;
  }
  return path;
}

// -------------------------------------------------------------
// Live SSE Streaming Client Handler
// -------------------------------------------------------------
function parseStreamingMarkdownPreview(md) {
  return md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/### (.*?)\n/g, '<h4 style="margin: 8px 0 4px; color: var(--brand-primary); font-size: 0.95rem;">$1</h4>')
    .replace(/## (.*?)\n/g, '<h3 style="margin: 10px 0 6px; color: var(--brand-primary); font-size: 1.05rem;">$1</h3>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
}

function createStreamingBubble(meta = {}) {
  const group = document.createElement('div');
  group.className = 'msg-group';
  const avatarClass = currentMode === 'competitive' ? 'bot-avatar competitive' : 'bot-avatar';
  const avatarIcon = currentMode === 'competitive' ? '⚡' : 'অগ';

  group.innerHTML = `
    <div class="msg-avatar ${avatarClass}">${avatarIcon}</div>
    <div class="msg-content-wrapper">
      <div class="msg-bubble bot-bubble">
        <div class="stream-live-badge">লাইভ সমাধান (Live)</div>
        <div class="msg-text-content"><span class="stream-text"></span><span class="stream-cursor"></span></div>
        <div class="bubble-actions" style="display: none;"></div>
      </div>
      <div class="msg-time">${getTimeString()}</div>
    </div>
  `;

  chatBox.appendChild(group);
  chatBox.scrollTop = chatBox.scrollHeight;

  const textEl = group.querySelector('.stream-text');
  const badgeEl = group.querySelector('.stream-live-badge');
  const cursorEl = group.querySelector('.stream-cursor');
  const bubbleActions = group.querySelector('.bubble-actions');

  return {
    group,
    update(rawText) {
      textEl.innerHTML = parseStreamingMarkdownPreview(rawText);
      chatBox.scrollTop = chatBox.scrollHeight;
    },
    finish(fullMarkdown) {
      if (badgeEl) badgeEl.remove();
      if (cursorEl) cursorEl.remove();

      const formattedHtml = parseMarkdownToHtml(fullMarkdown);
      const textContent = group.querySelector('.msg-text-content');
      textContent.innerHTML = formattedHtml;
      renderMathInElementSafely(textContent);

      const isSol = !!(meta && meta.isSolution);
      let notebookEntryId = null;
      if (isSol) {
        notebookEntryId = saveSolutionToNotebook(
          meta.query || "গণিত সমাধান",
          fullMarkdown,
          formattedHtml,
          meta.mode || currentMode,
          meta.lang || currentLang
        );
        updateDailyStreak();
      }

      const hasGraphableEquation = /(x\^2|x²|x\^3|x³|y\s*=|f\(x\)|sin|cos|tan|দ্বিঘাত|সমীকৰণ|quadratic|parabola|straight line|লেখচিত্ৰ)/i.test(fullMarkdown + ' ' + (meta.query || ''));
      const bookmarkBtnHtml = isSol ? `
        <button class="action-btn bookmark-btn" data-notebook-id="${notebookEntryId}" title="প্ৰশ্ন বহীত সংৰক্ষণ বা গুৰুত্বপূৰ্ণ চিহ্নিত কৰক">
          <span>⭐</span> সংৰক্ষণ
        </button>
      ` : '';
      const practiceBtnHtml = isSol ? `
        <button class="action-btn practice-btn" title="অনুশীলনৰ বাবে একে ধৰণৰ ৩ টা নতুন প্ৰশ্ন সংকেত আৰু উত্তৰৰ সৈতে চাওক">
          <span>🎯</span> অনুৰূপ ৩ টা প্ৰশ্ন
        </button>
      ` : '';
      const graphBtnHtml = hasGraphableEquation ? `
        <button class="action-btn graph-btn" title="এই সমীকৰণৰ 2D লেখচিত্ৰ (Graph) চাওক">
          <span>📊</span> লেখচিত্ৰ চাওক
        </button>
      ` : '';

      bubbleActions.style.display = 'flex';
      bubbleActions.innerHTML = `
        <button class="action-btn copy-btn" title="কপি কৰক"><span>📋</span> কপি</button>
        <button class="action-btn pdf-btn" title="PDF ৰূপে সংৰক্ষণ বা প্ৰিণ্ট কৰক"><span>📥</span> PDF</button>
        <button class="action-btn whatsapp-btn" title="WhatsApp-ত চেয়াৰ কৰক"><span>💬</span> WhatsApp</button>
        <button class="action-btn tts-btn" title="সমাধানটো অসমীয়াত পঢ়ি শুনাওক (Listen to Solution)"><span>🔊</span> শুনক</button>
        ${bookmarkBtnHtml}
        ${practiceBtnHtml}
        ${graphBtnHtml}
      `;

      const copyBtn = bubbleActions.querySelector('.copy-btn');
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(fullMarkdown.replace(/\$\$/g, '').replace(/\$/g, ''));
        copyBtn.innerHTML = `<span>✓</span> কপি হ'ল`;
        setTimeout(() => { copyBtn.innerHTML = `<span>📋</span> কপি`; }, 2000);
      });

      const pdfBtn = bubbleActions.querySelector('.pdf-btn');
      pdfBtn.addEventListener('click', () => {
        exportSolutionToPdf(fullMarkdown, formattedHtml, currentMode, currentLang);
      });

      const whatsappBtn = bubbleActions.querySelector('.whatsapp-btn');
      whatsappBtn.addEventListener('click', () => {
        shareSolutionOnWhatsapp(fullMarkdown);
      });

      const ttsBtn = bubbleActions.querySelector('.tts-btn');
      if (ttsBtn) {
        ttsBtn.addEventListener('click', () => {
          toggleSpeechSynthesis(fullMarkdown, ttsBtn);
        });
      }

      if (isSol && notebookEntryId) {
        const bookmarkBtn = bubbleActions.querySelector('.bookmark-btn');
        if (bookmarkBtn) {
          bookmarkBtn.addEventListener('click', () => {
            const isStarred = toggleBookmark(notebookEntryId);
            if (isStarred) {
              bookmarkBtn.classList.add('active');
              bookmarkBtn.innerHTML = `<span>⭐</span> সংৰক্ষিত`;
            } else {
              bookmarkBtn.classList.remove('active');
              bookmarkBtn.innerHTML = `<span>⭐</span> সংৰক্ষণ`;
            }
          });
        }
      }

      if (isSol) {
        const practiceBtn = bubbleActions.querySelector('.practice-btn');
        if (practiceBtn) {
          practiceBtn.addEventListener('click', () => {
            practiceBtn.disabled = true;
            practiceBtn.innerHTML = `<span>⏳</span> প্ৰশ্ন প্ৰস্তুত হৈছে...`;
            generateSimilarPracticeProblems(meta.query || "পূৰ্বৰ গণিত সমস্যা", fullMarkdown);
          });
        }
      }

      const graphBtn = bubbleActions.querySelector('.graph-btn');
      if (graphBtn) {
        graphBtn.addEventListener('click', () => {
          openGraphStudioWithContext(meta.query || "", fullMarkdown);
        });
      }

      chatBox.scrollTop = chatBox.scrollHeight;
    }
  };
}

async function solveViaBackendStream({ promptText, imageBase64, mimeType, onChunk }) {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const uid = getOrCreateUserId();
  const res = await fetch(getApiEndpoint('/api/solve-stream'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt: promptText,
      imageBase64: imageBase64,
      mimeType: mimeType,
      mode: currentMode,
      lang: currentLang,
      userApiKey: userApiKey,
      userId: uid,
      hintMode: currentHintMode
    })
  });

  if (!res.ok) {
    if (res.status === 403) {
      openAuthModalWithQuotaAlert();
    }
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('data: ')) {
        const jsonStr = trimmed.slice(6).trim();
        if (jsonStr) {
          try {
            const data = JSON.parse(jsonStr);
            if (data.error) {
              if (data.quotaExceeded) {
                openAuthModalWithQuotaAlert();
              }
              throw new Error(data.error);
            }
            if (data.chunk) {
              fullText += data.chunk;
              if (onChunk) onChunk(data.chunk, fullText);
            }
            if (data.done) {
              // Refresh quota usage in UI
              fetchUserProfile();
              return fullText;
            }
          } catch (pe) {
            if (pe.message && !pe.message.includes('JSON')) throw pe;
          }
        }
      }
    }
  }

  fetchUserProfile();
  return fullText;
}

async function solveViaBackendText(promptText) {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const uid = getOrCreateUserId();
  const res = await fetch(getApiEndpoint('/api/solve'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt: promptText,
      mode: currentMode,
      lang: currentLang,
      userApiKey: userApiKey,
      userId: uid,
      hintMode: currentHintMode
    })
  });
  if (!res.ok) {
    if (res.status === 403) {
      openAuthModalWithQuotaAlert();
    }
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  const data = await res.json();
  fetchUserProfile();
  return data.solution;
}

async function solveViaBackendPhoto(imageBase64, mimeType) {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const uid = getOrCreateUserId();
  const res = await fetch(getApiEndpoint('/api/solve-photo'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      imageBase64: imageBase64,
      mimeType: mimeType,
      mode: currentMode,
      lang: currentLang,
      userApiKey: userApiKey,
      userId: uid,
      hintMode: currentHintMode
    })
  });
  if (!res.ok) {
    if (res.status === 403) {
      openAuthModalWithQuotaAlert();
    }
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  const data = await res.json();
  fetchUserProfile();
  return data.solution;
}

// Direct Client-side Gemini fallback (used on GitHub Pages or when backend server is absent)
async function solveDirectClientGemini(promptText, imageBase64 = null, mimeType = 'image/jpeg') {
  if (!userApiKey) {
    settingsModal.classList.add('active');
    throw new Error("ফটো OCR আৰু AI ব্যৱহাৰৰ বাবে Gemini Key প্ৰয়োজন। অনুগ্ৰহ কৰি ওপৰৰ ⚙️ ছেটিংছত আপোনাৰ বিনামূলীয়া API Key সংৰক্ষণ কৰক।");
  }

  let langInstruction = "Response language MUST be Assamese (অসমীয়া). Use native Assamese math terms.";
  if (currentLang === 'en') {
    langInstruction = "Response language MUST be clear English. Use standard English mathematical terms and notations.";
  } else if (currentLang === 'bilingual') {
    langInstruction = "Response language MUST be Bilingual (অসমীয়া + English). Explain concepts in Assamese while providing key mathematical terms and formulas in English side-by-side in parentheses (e.g. 'চক্ৰবৃদ্ধি সূত (Compound Interest)', 'অতিভুজ (Hypotenuse)').";
  }

  const sysPrompt = currentMode === 'competitive'
    ? `You are Axomগণিত AI - Expert Competitive Exam Mentor for Assam Govt Exams (ADRE/APSC). Provide the FASTEST SHORTCUT TRICK (30-second shortcut), formula, and final answer with KaTeX LaTeX notation ($$ ... $$). ${langInstruction}`
    : `You are Axomগণিত AI - Senior Mathematics Teacher for SEBA/AHSEC Assam school students (Std 1-12). Provide comprehensive step-by-step solutions with KaTeX LaTeX notation ($$ ... $$). ${langInstruction}`;

  const parts = [{ text: sysPrompt }];

  if (imageBase64) {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    parts.push({
      text: `Please inspect this image carefully:
1. First, provide the Vision OCR transcription of the problem:
📷 **চিনাক্ত কৰা প্ৰশ্ন (Transcribed Problem):**
[Transcribe the exact problem in Assamese/English with KaTeX math notation]

2. Then, provide the complete solution:
📝 **সমাধান:**
[Provide the step-by-step mathematical solution with KaTeX]
${promptText ? `\nNote from student: ${promptText}` : ''}`
    });
    parts.push({
      inlineData: {
        mimeType: mimeType,
        data: cleanBase64
      }
    });
  } else {
    parts.push({ text: `শিক্ষাৰ্থীৰ প্ৰশ্ন:\n${promptText}` });
  }

  const clientModels = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.6-flash'];
  let lastErr = null;

  for (const model of clientModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${userApiKey}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: currentMode === 'competitive' ? 0.1 : 0.2,
            maxOutputTokens: 2000
          }
        })
      });

      if (resp.ok) {
        const data = await resp.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      } else {
        const errData = await resp.json().catch(() => ({}));
        lastErr = new Error(errData?.error?.message || `HTTP ${resp.status}`);
      }
    } catch (e) {
      lastErr = e;
    }
  }

  throw lastErr || new Error("সকলো AI মডেলে সঁহাৰি দিবলৈ ব্যৰ্থ হৈছে।");
}

// -------------------------------------------------------------
// Main Dispatcher
// -------------------------------------------------------------
async function handleSend() {
  const queryText = chatInput.value.trim();
  const imageAttachment = selectedImageBase64;
  const imageMime = selectedImageMime;

  if (!queryText && !imageAttachment) return;

  // Clear inputs
  chatInput.value = '';
  clearAttachedImage();
  updateClearBtn();

  appendUserMessage(queryText, imageAttachment);

  const indicatorId = appendTypingIndicator();
  const isStaticHost = (window.location.hostname.includes('github.io') || window.location.protocol === 'file:') && !backendApiUrl;

  // 1. Try Real-Time Live Streaming (SSE) for both text and photo
  if (!isStaticHost) {
    let streamBubble = null;
    let receivedFirstChunk = false;
    try {
      const solution = await solveViaBackendStream({
        promptText: queryText,
        imageBase64: imageAttachment,
        mimeType: imageMime,
        onChunk: (chunk, accText) => {
          if (!receivedFirstChunk) {
            receivedFirstChunk = true;
            removeTypingIndicator(indicatorId);
            streamBubble = createStreamingBubble({
              query: queryText || "📷 ফটোৰ পৰা চিনাক্ত কৰা প্ৰশ্ন",
              isSolution: true,
              mode: currentMode,
              lang: currentLang
            });
          }
          if (streamBubble) {
            streamBubble.update(accText);
          }
        }
      });

      if (receivedFirstChunk && streamBubble && solution) {
        streamBubble.finish(solution);
        return;
      }
    } catch (streamErr) {
      console.warn("Live stream failed, falling back to static solve:", streamErr);
      if (streamBubble && streamBubble.group) {
        streamBubble.group.remove();
      }
    }
  }

  // 2. Fallback: If an image is attached, run standard Photo OCR Solver
  if (imageAttachment) {
    if (isStaticHost && !userApiKey) {
      removeTypingIndicator(indicatorId);
      settingsModal.classList.add('active');
      appendBotMessage(
        "📷 **GitHub Pages-ত ফটো OCR আৰু AI ব্যৱহাৰৰ বাবে:**\n\n" +
        "GitHub Pages হৈছে এক স্থিৰ (Static) ৱেবছাইট য'ত কোনো চাৰ্ভাৰ সংলগ্ন নাথাকে।\n" +
        "ফটোৰ পৰা প্ৰশ্ন পঢ়ি সমাধান পাবলৈ অনুগ্ৰহ কৰি **⚙️ ছেটিংছত** আপোনাৰ বিনামূলীয়া Google Gemini API Key সংৰক্ষণ কৰক (কেৱল এবাৰ সংৰক্ষণ কৰিলেই হ'ব)।\n\n" +
        "👉 [Google AI Studio-ৰ পৰা বিনামূলীয়া Key লওক ↗](https://aistudio.google.com/app/apikey)"
      );
      return;
    }

    try {
      let solution;
      if (isStaticHost) {
        solution = await solveDirectClientGemini(queryText, imageAttachment, imageMime);
      } else {
        try {
          solution = await solveViaBackendPhoto(imageAttachment, imageMime);
        } catch (backendErr) {
          solution = await solveDirectClientGemini(queryText, imageAttachment, imageMime);
        }
      }
      removeTypingIndicator(indicatorId);
      appendBotMessage(solution, { query: queryText || "📷 ফটোৰ পৰা চিনাক্ত কৰা প্ৰশ্ন", isSolution: true, mode: currentMode, lang: currentLang });
      return;
    } catch (err) {
      removeTypingIndicator(indicatorId);
      appendBotMessage(`⚠️ **ফটো সমাধানত সমস্যা হৈছে:** ${err.message}\nদয়া কৰি ⚙️ ছেটিংছত API Key পৰীক্ষা কৰক।`);
      return;
    }
  }

  // 3. Fallback: Text Query via static API or Direct Gemini
  if (isStaticHost) {
    if (userApiKey) {
      try {
        const solution = await solveDirectClientGemini(queryText);
        removeTypingIndicator(indicatorId);
        appendBotMessage(solution, { query: queryText, isSolution: true, mode: currentMode, lang: currentLang });
        return;
      } catch (err) {
        console.warn("Direct Gemini failed on static host, falling back to local engine:", err);
      }
    }
  } else {
    try {
      const solution = await solveViaBackendText(queryText);
      removeTypingIndicator(indicatorId);
      appendBotMessage(solution, { query: queryText, isSolution: true, mode: currentMode, lang: currentLang });
      return;
    } catch (backendErr) {
      if (userApiKey) {
        try {
          const solution = await solveDirectClientGemini(queryText);
          removeTypingIndicator(indicatorId);
          appendBotMessage(solution, { query: queryText, isSolution: true, mode: currentMode, lang: currentLang });
          return;
        } catch (clientErr) {
          console.warn("Direct Gemini failed, falling back to local engine:", clientErr);
        }
      }
    }
  }

  // 4. Fallback: Local Offline Math.js Engine (Deterministic)
  removeTypingIndicator(indicatorId);
  const localAns = runLocalMathEngine(queryText);
  appendBotMessage(localAns, { query: queryText, isSolution: true, mode: currentMode, lang: currentLang });
}

// Local Deterministic Math Engine
function runLocalMathEngine(rawText) {
  const text = normalizeAssameseNumerals(rawText).toLowerCase();

  // Quadratic
  if (/দ্বিঘাত|quadratic|x\^2|x\*x|x²|x2/i.test(text)) {
    const nums = (text.match(/[+-]?\d+(\.\d+)?/g) || []).map(Number);
    if (nums.length >= 3) {
      const a = nums[0], b = nums[1], c = nums[2];
      const D = b*b - 4*a*c;
      const sqrtD = Math.sqrt(Math.abs(D));
      let steps = `**দ্বিঘাত সমীকৰণৰ অফলাইন সমাধান:**\n\n`;
      steps += `সমীকৰণ: $$${a}x^2 + (${b})x + (${c}) = 0$$\n\n`;
      steps += `[ধাপ 1]: **ভেদনিৰূপক $D$ নিৰ্ণয়:**\n$$D = b^2 - 4ac = (${b})^2 - 4(${a})(${c}) = ${D}$$\n\n`;
      if (D > 0) {
        const x1 = (-b + sqrtD)/(2*a), x2 = (-b - sqrtD)/(2*a);
        steps += `[ধাপ 2]: **বাস্তৱ মূলসমূহ:**\n$$x = \\frac{-b \\pm \\sqrt{D}}{2a}$$\n`;
        steps += `$$x_1 = ${x1.toFixed(4)}, \\quad x_2 = ${x2.toFixed(4)}$$\n\n`;
        steps += `**উত্তৰ:** $x = ${x1.toFixed(4)}$ বা $x = ${x2.toFixed(4)}$`;
      } else {
        const r = -b/(2*a);
        steps += `**উত্তৰ:** $x = ${r.toFixed(4)}$`;
      }
      return steps;
    }
  }

  // Fractions
  const fracMatch = text.match(/(\d+)\/(\d+)\s*([\+\-\*\/])\s*(\d+)\/(\d+)/);
  if (fracMatch) {
    const n1 = parseInt(fracMatch[1]), d1 = parseInt(fracMatch[2]), n2 = parseInt(fracMatch[4]), d2 = parseInt(fracMatch[5]);
    const lcm = (d1 * d2) / ((a,b) => { while(b){let t=b; b=a%b; a=t;} return a; })(d1, d2);
    const sum = (n1 * (lcm/d1)) + (n2 * (lcm/d2));
    return `**ভগ্নাংশৰ সমাধান:**\n$$\\frac{${n1}}{${d1}} + \\frac{${n2}}{${d2}} = \\frac{${sum}}{${lcm}}$$\n**উত্তৰ:** $$\\frac{${sum}}{${lcm}} \\approx ${(sum/lcm).toFixed(4)}$$`;
  }

  // Simple math expression
  try {
    let clean = text.replace(/বিয়োগ|বিয়োগ/g, '-').replace(/যোগ/g, '+').replace(/গুণ|পূৰণ|×/g, '*').replace(/ভাগ|হৰণ|÷/g, '/');
    clean = clean.replace(/[^0-9\.\+\-\*\/\(\)\^\sdeg]/g, '').trim();
    if (clean) {
      const val = math.evaluate(clean);
      return `**গণনাৰ ফলাফল:**\n$$${clean} = ${val}$$\n**উত্তৰ:** **${val}** (অসমীয়া সংখ্যাত: **${toAssameseDigits(val)}**)`;
    }
  } catch (err) {}

  return "দুখিত — অফলাইন ইঞ্জিনে এই প্ৰশ্নটো পোনপটীয়াকৈ সমাধান কৰিব নোৱাৰিলে। ছাৰ্ভাৰ চলাই লওক (`npm start`) বা কেমেৰা বুটামেৰে প্ৰশ্নৰ ছবি আপলোড কৰক।";
}

// -------------------------------------------------------------
// Interactive Exam PYQ Bank & Mock Practice Quiz Controller
// -------------------------------------------------------------
const openQuizBtn = document.getElementById('openQuizBtn');
const quizModal = document.getElementById('quizModal');
const closeQuizModalBtn = document.getElementById('closeQuizModalBtn');
const quizTabPractice = document.getElementById('quizTabPractice');
const quizTabMock = document.getElementById('quizTabMock');
const quizFilterPills = document.querySelectorAll('#quizFilterPills .filter-pill');
const mockQuizBar = document.getElementById('mockQuizBar');
const quizTimerText = document.getElementById('quizTimerText');
const quizScoreText = document.getElementById('quizScoreText');
const restartQuizBtn = document.getElementById('restartQuizBtn');
const quizQuestionsContainer = document.getElementById('quizQuestionsContainer');

let currentQuizTab = 'practice'; // 'practice' | 'mock'
let currentQuizCategory = 'all'; // 'all' | 'adre' | 'apsc' | 'seba' | 'ahsec'
let activeQuizQuestions = [];
let quizTimerId = null;
let quizRemainingSeconds = 300;
let userQuizScore = 0;
let answeredQuestionsCount = 0;

// Local fallback questions if backend endpoint is unavailable
const LOCAL_PYQ_FALLBACK = [
  {
    id: "adre_01",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "লাভ আৰু লোকচান (Profit & Loss)",
    question: "এজন ব্যৱসায়ীয়ে এটা সামগ্ৰী ₹৪৫০ টকাত বিক্ৰী কৰি ১০% লোকচান ভৰিলে। ২০% লাভ কৰিবলৈ তেওঁ সামগ্ৰীটো কিমান টকাত বিক্ৰী কৰিব লাগিব?",
    options: ["₹৫৫০", "₹৫৮০", "₹৬০০", "₹৬২০"],
    correctIndex: 2,
    exam: "ADRE Grade III 2022",
    formula: "SP₂ = SP₁ × (100 + P%) / (100 - L%)",
    shortcut: "ক্ৰয়মূল্য (CP) = 450 / 0.9 = ₹500। ২০% লাভত বিক্ৰীমূল্য (SP) = 500 × 1.20 = ₹600। পোনে পোনে: 450 × (120 / 90) = ₹600।"
  },
  {
    id: "adre_02",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "সময় আৰু কাম (Time & Work)",
    question: "A-ই এটা কাম ১২ দিনত আৰু B-ই সেই কাম ১৮ দিনত সম্পূৰ্ণ কৰিব পাৰে। দুয়োজনে একেলগে কামটো আৰম্ভ কৰিলে কামটো শেষ হ'বলৈ কিমান দিন লাগিব?",
    options: ["৬ দিন", "৭.২ দিন (৭ ১/৫ দিন)", "৮ দিন", "১০ দিন"],
    correctIndex: 1,
    exam: "ADRE Grade IV 2024",
    formula: "মুঠ সময় = (A × B) / (A + B) বা LCM পদ্ধতি",
    shortcut: "মুঠ কাম = LCM(12, 18) = 36 একক। A-ৰ ক্ষমতা = 3, B-ৰ ক্ষমতা = 2। মুঠ ক্ষমতা = 5 একক/দিন। দিন = 36 / 5 = ৭.২ দিন।"
  },
  {
    id: "adre_03",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "অনুপাত আৰু সমানুপাত (Ratio & Proportion)",
    question: "যদি A : B = 2 : 3 আৰু B : C = 4 : 5 হয়, তেন্তে A : B : C-ৰ অনুপাত কিমান হ'ব?",
    options: ["8 : 12 : 15", "6 : 9 : 15", "8 : 10 : 15", "2 : 4 : 5"],
    correctIndex: 0,
    exam: "Assam Police SI / ADRE",
    formula: "A : B : C = (A×B₁) : (B×B₁) : (B×C₁)",
    shortcut: "A : B = 2 : 3 আৰু B : C = 4 : 5। B-ক সমান কৰক: (2×4) : (3×4) : (3×5) = 8 : 12 : 15।"
  },
  {
    id: "adre_04",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "চক্ৰবৃদ্ধি আৰু সৰল সূত (CI & SI Difference)",
    question: "₹৮,০০০ টকাৰ ওপৰত বাৰ্ষিক ১০% হাৰত ২ বছৰৰ চক্ৰবৃদ্ধি সূত (CI) আৰু সৰল সূত (SI)-ৰ পাৰ্থক্য কিমান?",
    options: ["₹৬০", "₹৭০", "₹৮০", "₹১০০"],
    correctIndex: 2,
    exam: "ADRE Grade III Exam",
    formula: "২ বছৰৰ পাৰ্থক্য = P × (R / 100)²",
    shortcut: "পাৰ্থক্য = 8000 × (10/100)² = 8000 × (1/100) = ₹৮০।"
  },
  {
    id: "adre_05",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "গতি আৰু দূৰত্ব (Speed, Distance & Train)",
    question: "১৫০ মিটাৰ দীঘল এখন ৰে'লগাড়ী ৫৪ কিমি/ঘণ্টা বেগত গৈ থকা অৱস্থাত এটা টেলিগ্ৰাফ খুটি অতিক্ৰম কৰিবলৈ কিমান সময় ল'ব?",
    options: ["৮ ছেকেণ্ড", "১০ ছেকেণ্ড", "১২ ছেকেণ্ড", "১৫ ছেকেণ্ড"],
    correctIndex: 1,
    exam: "Assam Direct Recruitment Examination",
    formula: "সময় = দূৰত্ব / বেগ ; km/h ক m/s কৰিবলৈ 5/18 ৰে গুণ কৰক",
    shortcut: "বেগ = 54 × (5/18) = 15 m/s। সময় = 150 / 15 = ১০ ছেকেণ্ড।"
  },
  {
    id: "apsc_01",
    categoryKey: "apsc",
    category: "APSC CCE CSAT",
    topic: "বিন্যাস আৰু সমাবেশ (Permutation & Combination)",
    question: "'ASSAM' শব্দটোৰ আখৰসমূহ ব্যৱহাৰ কৰি মুঠ কিমানটা ভিন্ন শব্দ গঠন কৰিব পাৰি?",
    options: ["৩০ টা", "৬০ টা", "১২০ টা", "২৪০ টা"],
    correctIndex: 1,
    exam: "APSC CCE Prelims CSAT",
    formula: "মুঠ বিন্যাস = n! / (p! × q!...)",
    shortcut: "মুঠ আখৰ n = 5 (A আহিছে দুবাৰ, S আহিছে দুবাৰ, M এবাৰ)। বিন্যাস = 5! / (2! × 2!) = 120 / 4 = ৬০ টা।"
  },
  {
    id: "apsc_02",
    categoryKey: "apsc",
    category: "APSC CCE CSAT",
    topic: "সংখ্যা তত্ত্ব (Number System - Remainder Theorem)",
    question: "2^31 ক 5 ৰে হৰণ কৰিলে ভাগশেষ (Remainder) কিমান থাকিব?",
    options: ["১", "২", "৩", "৪"],
    correctIndex: 2,
    exam: "APSC Prelims GS Paper II (CSAT)",
    formula: "চক্ৰীয়তা: 2¹=2, 2²=4, 2³=8≡3, 2⁴=16≡1 (mod 5)",
    shortcut: "2⁴ ≡ 1 (mod 5)। 31 = 4 × 7 + 3। সেয়েহে 2³¹ ≡ 2³ = 8 ≡ 3 (mod 5)। ভাগশেষ হ'ব ৩।"
  },
  {
    id: "seba_01",
    categoryKey: "seba",
    category: "SEBA Class 10 (HSLC)",
    topic: "দ্বিঘাত সমীকৰণ (Quadratic Equations)",
    question: "দ্বিঘাত সমীকৰণ 2x² - 7x + 3 = 0 ৰ মূলদ্বয় নিৰূপকৰ দ্বাৰা নিৰ্ণয় কৰক।",
    options: ["x = 3, 1/2", "x = -3, -1/2", "x = 2, 3/2", "x = 1, 3"],
    correctIndex: 0,
    exam: "SEBA HSLC Board Exam",
    formula: "নিৰূপক D = b² - 4ac ; x = (-b ± √D) / 2a",
    shortcut: "D = (-7)² - 4(2)(3) = 49 - 24 = 25 > 0। x = (7 ± 5) / 4 ⇒ x = 3 অথবা 1/2।"
  },
  {
    id: "seba_02",
    categoryKey: "seba",
    category: "SEBA Class 10 (HSLC)",
    topic: "সমান্তৰ প্ৰগতি (Arithmetic Progression)",
    question: "সমান্তৰ প্ৰগতি 2, 7, 12, ... ৰ ১০ম পদটো (10th term) কিমান?",
    options: ["৪৫", "৪৭", "৪৯", "৫২"],
    correctIndex: 1,
    exam: "SEBA Class 10 HSLC",
    formula: "a_n = a + (n - 1)d",
    shortcut: "a = 2, d = 5। T₁₀ = 2 + (10 - 1) × 5 = 2 + 45 = ৪৭।"
  },
  {
    id: "ahsec_01",
    categoryKey: "ahsec",
    category: "AHSEC Class 12",
    topic: "অৱকলন (Calculus - Differentiation)",
    question: "যদি y = sin(x² + 5), তেন্তে dy/dx কিমান?",
    options: ["cos(x² + 5)", "2x cos(x² + 5)", "-2x cos(x² + 5)", "2x sin(x² + 5)"],
    correctIndex: 1,
    exam: "AHSEC Class 12 Board Exam",
    formula: "চেইন নিয়ম: d/dx[f(g(x))] = f'(g(x)) × g'(x)",
    shortcut: "dy/dx = cos(x² + 5) × d/dx(x² + 5) = 2x cos(x² + 5)।"
  }
];

async function fetchPyqs(category = 'all', isQuiz = false) {
  try {
    const url = getApiEndpoint(`/api/pyqs?category=${category}&quiz=${isQuiz}&count=5`);
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data && data.pyqs && data.pyqs.length > 0) {
        return data.pyqs;
      }
    }
  } catch(e) {
    console.warn("Backend PYQ fetch fallback to local bank:", e.message);
  }

  let list = LOCAL_PYQ_FALLBACK;
  if (category !== 'all') {
    list = list.filter(q => q.categoryKey === category);
  }
  if (isQuiz) {
    const shuffled = [...list].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, 5);
  }
  return list;
}

function openQuizModal() {
  quizModal.classList.add('active');
  loadQuizQuestions();
}

function closeQuizModal() {
  quizModal.classList.remove('active');
  stopQuizTimer();
}

function stopQuizTimer() {
  if (quizTimerId) {
    clearInterval(quizTimerId);
    quizTimerId = null;
  }
}

function startQuizTimer() {
  stopQuizTimer();
  quizRemainingSeconds = 300;
  updateTimerDisplay();
  quizTimerId = setInterval(() => {
    quizRemainingSeconds--;
    updateTimerDisplay();
    if (quizRemainingSeconds <= 0) {
      stopQuizTimer();
      alert(`⏱️ সময় উকলিল! আপোনাৰ ফলাফল: ${userQuizScore} / ${activeQuizQuestions.length}`);
    }
  }, 1000);
}

function updateTimerDisplay() {
  const mins = Math.floor(quizRemainingSeconds / 60);
  const secs = quizRemainingSeconds % 60;
  quizTimerText.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function loadQuizQuestions() {
  quizQuestionsContainer.innerHTML = '<div style="padding:24px; text-align:center; color:var(--text-muted);">প্ৰশ্নসমূহ লোড কৰা হৈছে... ⏳</div>';
  
  const isQuizMode = currentQuizTab === 'mock';
  activeQuizQuestions = await fetchPyqs(currentQuizCategory, isQuizMode);
  
  if (isQuizMode) {
    mockQuizBar.style.display = 'flex';
    userQuizScore = 0;
    answeredQuestionsCount = 0;
    quizScoreText.textContent = `স্ক’ৰ: ০/${activeQuizQuestions.length}`;
    startQuizTimer();
  } else {
    mockQuizBar.style.display = 'none';
    stopQuizTimer();
  }

  renderQuestionCards(activeQuizQuestions, isQuizMode);
}

function renderQuestionCards(questions, isQuizMode) {
  if (!questions || questions.length === 0) {
    quizQuestionsContainer.innerHTML = `
      <div class="empty-state-card">
        <div class="empty-state-icon">📝</div>
        <div class="empty-state-title">এই শ্ৰেণীত কোনো প্ৰশ্ন পোৱা নগ’ল</div>
        <div class="empty-state-desc">অনুগ্ৰহ কৰি আন কোনো বিষয় বা শ্ৰেণী নিৰ্বাচন কৰক অথবা 'সকলো' শ্ৰেণী বাছক।</div>
        <button type="button" class="btn-secondary" onclick="document.querySelector('#quizFilterPills [data-category=\\'all\\']')?.click();" style="padding:6px 14px; font-size:0.82rem; margin-top:6px; cursor:pointer;">সকলো প্ৰশ্ন চাওক</button>
      </div>
    `;
    return;
  }

  quizQuestionsContainer.innerHTML = '';
  questions.forEach((q, idx) => {
    const card = document.createElement('div');
    card.className = 'pyq-item-card';
    card.id = `pyq_card_${q.id || idx}`;

    const optionsHtml = (q.options || []).map((opt, optIdx) => `
      <button class="pyq-option-btn" data-qid="${q.id || idx}" data-opt="${optIdx}">
        <span style="opacity:0.7; font-weight:600;">${String.fromCharCode(65 + optIdx)}.</span>
        <span>${escapeHtml(opt)}</span>
      </button>
    `).join('');

    card.innerHTML = `
      <div class="pyq-header">
        <div style="display:flex; align-items:center; gap:6px;">
          <span class="pyq-badge">${escapeHtml(q.exam || 'Exam PYQ')}</span>
          <span class="pyq-topic">${escapeHtml(q.topic || '')}</span>
        </div>
        <span style="font-size:0.75rem; color:var(--text-dim);">#${idx + 1}</span>
      </div>

      <div class="pyq-question-text">
        ${escapeHtml(q.question)}
      </div>

      <div class="pyq-options-grid">
        ${optionsHtml}
      </div>

      <div class="pyq-solution-box" id="sol_box_${q.id || idx}">
        <div style="font-weight:600; color:var(--accent); margin-bottom:4px;">
          💡 সঠিক উত্তৰ: ${q.options ? q.options[q.correctIndex] : ''} ${q.formula ? `• সূত্ৰ: ${q.formula}` : ''}
        </div>
        <div>${escapeHtml(q.shortcut || 'কোনো চৰ্টকাট নাই।')}</div>
      </div>

      <div class="pyq-action-bar">
        <button class="btn-reveal-solution" data-sol-target="sol_box_${q.id || idx}">
          <span>💡</span> <span>চৰ্টকাট / সমাধান চাওক</span>
        </button>
        <button class="btn-ask-chat" data-query="${escapeHtml(q.question)}">
          <span>💬</span> <span>AI ক চাটত সোধক</span>
        </button>
      </div>
    `;

    quizQuestionsContainer.appendChild(card);
  });

  // Attach option click listeners
  quizQuestionsContainer.querySelectorAll('.pyq-option-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const qid = btn.getAttribute('data-qid');
      const optIdx = parseInt(btn.getAttribute('data-opt'), 10);
      const question = questions.find(item => String(item.id) === String(qid)) || questions[parseInt(qid, 10)];
      if (!question) return;

      const parentCard = btn.closest('.pyq-item-card');
      const allOptBtns = parentCard.querySelectorAll('.pyq-option-btn');
      
      if (parentCard.dataset.answered === 'true') return;
      parentCard.dataset.answered = 'true';

      const isCorrect = (optIdx === question.correctIndex);
      if (isCorrect) {
        btn.classList.add('correct');
        if (isQuizMode) userQuizScore++;
      } else {
        btn.classList.add('wrong');
        allOptBtns[question.correctIndex]?.classList.add('correct');
      }

      const solBox = parentCard.querySelector('.pyq-solution-box');
      if (solBox) solBox.classList.add('open');

      if (isQuizMode) {
        answeredQuestionsCount++;
        quizScoreText.textContent = `স্ক’ৰ: ${userQuizScore}/${questions.length}`;
        if (answeredQuestionsCount >= questions.length) {
          stopQuizTimer();
          setTimeout(() => {
            alert(`🎉 অভিনন্দন! আপুনি ${questions.length} টাৰ ভিতৰত ${userQuizScore} টা প্ৰশ্নৰ সঠিক উত্তৰ দিলে।`);
          }, 300);
        }
      }
    });
  });

  // Attach reveal buttons
  quizQuestionsContainer.querySelectorAll('.btn-reveal-solution').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-sol-target');
      const solBox = document.getElementById(targetId);
      if (solBox) {
        solBox.classList.toggle('open');
        btn.querySelector('span:last-child').textContent = solBox.classList.contains('open') ? 'সমাধান লুকুৱাওক' : 'চৰ্টকাট / সমাধান চাওক';
      }
    });
  });

  // Attach "Ask in Chat" buttons
  quizQuestionsContainer.querySelectorAll('.btn-ask-chat').forEach(btn => {
    btn.addEventListener('click', () => {
      const query = btn.getAttribute('data-query');
      closeQuizModal();
      chatInput.value = query;
      chatInput.focus();
      handleSend();
    });
  });

  // Render KaTeX formulas in newly added question cards
  renderMathInElementSafely(quizQuestionsContainer);
}

// Modal open/close bindings
if (openQuizBtn) openQuizBtn.addEventListener('click', openQuizModal);
if (closeQuizModalBtn) closeQuizModalBtn.addEventListener('click', closeQuizModal);
quizModal.addEventListener('click', (e) => {
  if (e.target === quizModal) closeQuizModal();
});

// Tab Switchers
quizTabPractice.addEventListener('click', () => {
  currentQuizTab = 'practice';
  quizTabPractice.classList.add('active');
  quizTabMock.classList.remove('active');
  loadQuizQuestions();
});

quizTabMock.addEventListener('click', () => {
  currentQuizTab = 'mock';
  quizTabMock.classList.add('active');
  quizTabPractice.classList.remove('active');
  loadQuizQuestions();
});

// Category Filter Pills
quizFilterPills.forEach(pill => {
  pill.addEventListener('click', () => {
    quizFilterPills.forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    currentQuizCategory = pill.getAttribute('data-category') || 'all';
    loadQuizQuestions();
  });
});

if (restartQuizBtn) {
  restartQuizBtn.addEventListener('click', () => {
    loadQuizQuestions();
  });
}

// -------------------------------------------------------------
// PWA Installation & Service Worker Controller
// -------------------------------------------------------------
let deferredPrompt = null;
const pwaInstallBtn = document.getElementById('pwaInstallBtn');
const pwaModal = document.getElementById('pwaModal');
const closePwaModalBtn = document.getElementById('closePwaModalBtn');
const triggerNativeInstallBtn = document.getElementById('triggerNativeInstallBtn');

// Detect if running inside standalone PWA mode
const isRunningStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

if (isRunningStandalone && pwaInstallBtn) {
  pwaInstallBtn.innerHTML = '<span>✓</span> <span>ইনষ্টল কৰা আছে</span>';
  pwaInstallBtn.style.background = 'rgba(16, 185, 129, 0.1)';
  pwaInstallBtn.style.animation = 'none';
}

// Register Service Worker for offline capabilities
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js', { scope: './' })
      .then((reg) => {
        console.log('[PWA] Service Worker registered, scope:', reg.scope);
      })
      .catch((err) => {
        console.warn('[PWA] Service Worker registration failed:', err);
      });
  });
}

// Listen for beforeinstallprompt event
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  console.log('[PWA] beforeinstallprompt captured successfully');
  if (pwaInstallBtn) {
    pwaInstallBtn.style.display = 'inline-flex';
  }
});

function openPwaModal() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(({ outcome }) => {
      console.log('[PWA] User choice outcome:', outcome);
      deferredPrompt = null;
    });
    return;
  }
  if (pwaModal) pwaModal.classList.add('active');
}

function closePwaModal() {
  if (pwaModal) pwaModal.classList.remove('active');
}

if (pwaInstallBtn) {
  pwaInstallBtn.addEventListener('click', openPwaModal);
}
if (closePwaModalBtn) {
  closePwaModalBtn.addEventListener('click', closePwaModal);
}
if (pwaModal) {
  pwaModal.addEventListener('click', (e) => {
    if (e.target === pwaModal) closePwaModal();
  });
}
if (triggerNativeInstallBtn) {
  triggerNativeInstallBtn.addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log('[PWA] User choice outcome:', outcome);
      deferredPrompt = null;
      closePwaModal();
    } else {
      alert("ব্ৰাউজাৰৰ ওপৰৰ সোঁফালৰ তিনিটা ফুটত (⋮) ক্লিক কৰি 'Install app' বা 'Add to Home screen' বাছক।");
      closePwaModal();
    }
  });
}

window.addEventListener('appinstalled', () => {
  console.log('[PWA] Axomganit successfully installed!');
  closePwaModal();
  if (pwaInstallBtn) {
    pwaInstallBtn.innerHTML = '<span>✓</span> <span>ইনষ্টল কৰা আছে</span>';
    pwaInstallBtn.style.animation = 'none';
  }
  appendBotMessage("🎉 **Axomগণিত Pro মবাইল এপ ইনষ্টল কৰা হ’ল!** আপুনি এতিয়া হোম স্ক্ৰীনৰ পৰা পোনপটীয়াকৈ আৰু অফলাইনতো ব্যৱহাৰ কৰিব পাৰিব।");
});

// -------------------------------------------------------------
// Solved History, Revision Notebook & Daily Study Streak Controller
// -------------------------------------------------------------
const notebookModal = document.getElementById('notebookModal');
const notebookBtn = document.getElementById('notebookBtn');
const closeNotebookModalBtn = document.getElementById('closeNotebookModalBtn');
const notebookBadge = document.getElementById('notebookBadge');
const notebookTotalCount = document.getElementById('notebookTotalCount');
const notebookSearchInput = document.getElementById('notebookSearchInput');
const notebookFilterPills = document.getElementById('notebookFilterPills');
const notebookListContainer = document.getElementById('notebookListContainer');
const clearAllNotebookBtn = document.getElementById('clearAllNotebookBtn');
const exportAllNotebookBtn = document.getElementById('exportAllNotebookBtn');
const streakBadge = document.getElementById('streakBadge');
const streakCountEl = document.getElementById('streakCount');
const modalStreakCountEl = document.getElementById('modalStreakCount');

let activeNotebookFilter = 'all';

function toAssameseDigits(num) {
  const asDigits = ['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
  return String(num).replace(/[0-9]/g, d => asDigits[+d]);
}

function getNotebookEntries() {
  try {
    const raw = localStorage.getItem('axomganit_notebook');
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn("Error reading notebook from localStorage:", e);
    return [];
  }
}

function saveNotebookEntries(entries) {
  try {
    localStorage.setItem('axomganit_notebook', JSON.stringify(entries));
    updateNotebookBadge(entries.length);
  } catch (e) {
    console.warn("Error saving notebook to localStorage:", e);
  }
}

function updateNotebookBadge(count) {
  if (notebookBadge) {
    if (count > 0) {
      notebookBadge.textContent = toAssameseDigits(count);
      notebookBadge.style.display = 'inline-block';
    } else {
      notebookBadge.style.display = 'none';
    }
  }
  const menuNotebookBadge = document.getElementById('menuNotebookBadge');
  if (menuNotebookBadge) {
    if (count > 0) {
      menuNotebookBadge.textContent = toAssameseDigits(count);
      menuNotebookBadge.style.display = 'inline-block';
    } else {
      menuNotebookBadge.style.display = 'none';
    }
  }
  if (notebookTotalCount) {
    notebookTotalCount.textContent = toAssameseDigits(count);
  }
}

function saveSolutionToNotebook(query, markdown, html, mode, lang) {
  try {
    const entries = getNotebookEntries();
    const id = 'nb_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
    const now = new Date();
    const dateStr = now.toLocaleDateString('as-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });

    const newEntry = {
      id,
      query: (query || "গণিত প্ৰশ্ন").slice(0, 300),
      markdown: markdown || "",
      html: html || "",
      mode: mode || "school",
      lang: lang || "as",
      dateStr: dateStr,
      timestamp: now.getTime(),
      starred: false
    };

    // Add to beginning, limit to 80 items to avoid localStorage limits
    entries.unshift(newEntry);
    if (entries.length > 80) entries.pop();

    saveNotebookEntries(entries);
    return id;
  } catch (e) {
    console.warn("Could not save to notebook:", e);
    return null;
  }
}

function toggleBookmark(id) {
  const entries = getNotebookEntries();
  const entry = entries.find(e => e.id === id);
  if (!entry) return false;
  entry.starred = !entry.starred;
  saveNotebookEntries(entries);
  if (notebookModal && notebookModal.classList.contains('active')) {
    renderNotebookList(activeNotebookFilter, notebookSearchInput ? notebookSearchInput.value : '');
  }
  return entry.starred;
}

function deleteNotebookEntry(id) {
  let entries = getNotebookEntries();
  entries = entries.filter(e => e.id !== id);
  saveNotebookEntries(entries);
  renderNotebookList(activeNotebookFilter, notebookSearchInput ? notebookSearchInput.value : '');
}

function clearAllNotebook() {
  if (!confirm("আপুনি নিশ্চিতনে যে আপোনাৰ বহীৰ সকলো সাঁচি ৰখা প্ৰশ্ন আৰু সমাধান মচিব বিচাৰে?")) {
    return;
  }
  localStorage.removeItem('axomganit_notebook');
  updateNotebookBadge(0);
  renderNotebookList(activeNotebookFilter, '');
}

// Daily Streak Engine
function getDailyStreak() {
  try {
    const raw = localStorage.getItem('axomganit_streak');
    return raw ? JSON.parse(raw) : { count: 1, lastDate: new Date().toISOString().slice(0, 10) };
  } catch(e) {
    return { count: 1, lastDate: new Date().toISOString().slice(0, 10) };
  }
}

function updateDailyStreak() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const streakData = getDailyStreak();
    
    if (streakData.lastDate === today) {
      // Already recorded today, keep current streak
      renderStreakUI(streakData.count);
      return;
    }

    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (streakData.lastDate === yesterday) {
      streakData.count += 1;
    } else {
      // Missed a day or first time
      streakData.count = 1;
    }
    streakData.lastDate = today;
    localStorage.setItem('axomganit_streak', JSON.stringify(streakData));
    renderStreakUI(streakData.count);
  } catch (e) {
    console.warn("Daily streak error:", e);
  }
}

function renderStreakUI(count) {
  const asCount = toAssameseDigits(count) + ' দিন';
  if (streakCountEl) streakCountEl.textContent = asCount;
  if (modalStreakCountEl) modalStreakCountEl.textContent = asCount;
}

function renderNotebookList(filter = 'all', searchQuery = '') {
  if (!notebookListContainer) return;
  const entries = getNotebookEntries();
  const q = (searchQuery || '').trim().toLowerCase();

  const filtered = entries.filter(item => {
    // Mode / Star filter
    if (filter === 'starred' && !item.starred) return false;
    if (filter === 'school' && item.mode !== 'school') return false;
    if (filter === 'competitive' && item.mode !== 'competitive') return false;

    // Search query
    if (q) {
      const matchQuery = (item.query || '').toLowerCase().includes(q);
      const matchMarkdown = (item.markdown || '').toLowerCase().includes(q);
      return matchQuery || matchMarkdown;
    }
    return true;
  });

  if (filtered.length === 0) {
    notebookListContainer.innerHTML = `
      <div class="empty-state-card">
        <div class="empty-state-icon">📓</div>
        <div class="empty-state-title">
          ${q ? 'বিচৰা বিষয়ৰ কোনো প্ৰশ্ন পোৱা নগ’ল' : 'মোৰ গণিত বহী এতিয়া খালী'}
        </div>
        <div class="empty-state-desc">
          ${q ? `"${escapeHtml(q)}" ৰ সৈতে মিল থকা সমাধান পোৱা নগ’ল। অনুগ্ৰহ কৰি অন্য শব্দ বা সূত্ৰ বিচাৰি চাওক।` : 'যিকোনো গণিত প্ৰশ্ন সমাধান কৰাৰ পিছত সমাধান কাৰ্ডত থকা <strong>⭐ সংৰক্ষণ</strong> বুটামত ক্লিক কৰিলে আপোনাৰ এই বহীত সংৰক্ষিত হৈ থাকিব।'}
        </div>
        ${q ? `<button type="button" class="btn-secondary" onclick="document.getElementById('notebookSearchInput').value=''; renderNotebookList('${filter}', '');" style="padding:6px 14px; font-size:0.82rem; margin-top:6px; cursor:pointer;">অনুসন্ধান ৰিচেট কৰক</button>` : ''}
      </div>
    `;
    return;
  }

  let html = '';
  filtered.forEach(item => {
    const modeBadge = item.mode === 'competitive' 
      ? '<span style="background:rgba(245, 158, 11, 0.15); color:#f59e0b; padding:1px 6px; border-radius:4px; font-weight:600;">⚡ ADRE/চাকৰি</span>'
      : '<span style="background:rgba(37, 99, 235, 0.15); color:var(--accent); padding:1px 6px; border-radius:4px; font-weight:600;">🎓 SEBA/বিদ্যালয়</span>';
    
    const starClass = item.starred ? 'active' : '';
    const starText = item.starred ? '⭐ সংৰক্ষিত' : '☆ সংৰক্ষণ';

    html += `
      <div class="notebook-card-item" id="card_${item.id}">
        <div class="notebook-card-header">
          <div class="notebook-query-text">${escapeHtml(item.query)}</div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="action-btn bookmark-btn ${starClass}" onclick="handleNotebookStar('${item.id}')" title="গুৰুত্বপূৰ্ণ চিহ্নিত কৰক" style="padding:2px 8px; font-size:0.75rem;">
              <span>${starText}</span>
            </button>
            <button class="btn-icon" onclick="handleNotebookDelete('${item.id}')" title="মচি পেলাওক" style="width:28px; height:28px; font-size:0.8rem; color:#ef4444;">
              ✕
            </button>
          </div>
        </div>
        <div class="notebook-meta-tags">
          <span>📅 ${item.dateStr || ''}</span>
          <span>${modeBadge}</span>
        </div>
        <div class="notebook-actions-bar">
          <button class="action-btn" onclick="toggleNotebookSolutionPreview('${item.id}')" style="font-size:0.75rem;">
            <span>👁️</span> <span id="toggleText_${item.id}">সমাধান চাওক ▾</span>
          </button>
          <button class="action-btn" onclick="exportSingleNotebookPdf('${item.id}')" style="font-size:0.75rem;">
            <span>📥</span> PDF
          </button>
          <button class="action-btn" onclick="shareSingleNotebookWhatsapp('${item.id}')" style="font-size:0.75rem;">
            <span>💬</span> WhatsApp
          </button>
        </div>
        <div class="notebook-solution-preview" id="sol_${item.id}">
          <div class="msg-text-content">${item.html || parseMarkdownToHtml(item.markdown)}</div>
        </div>
      </div>
    `;
  });

  notebookListContainer.innerHTML = html;

  // Render Math on all cards in view
  if (window.renderMathInElement) {
    try {
      renderMathInElement(notebookListContainer, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false }
        ],
        throwOnError: false
      });
    } catch(e) {}
  }
}

// Window scoped handlers for inline card clicks
window.handleNotebookStar = function(id) {
  toggleBookmark(id);
};

window.handleNotebookDelete = function(id) {
  deleteNotebookEntry(id);
};

window.toggleNotebookSolutionPreview = function(id) {
  const el = document.getElementById('sol_' + id);
  const textEl = document.getElementById('toggleText_' + id);
  if (!el) return;
  const isOpen = el.classList.contains('open');
  if (isOpen) {
    el.classList.remove('open');
    if (textEl) textEl.textContent = 'সমাধান চাওক ▾';
  } else {
    el.classList.add('open');
    if (textEl) textEl.textContent = 'সমাধান লুকুৱাওক ▴';
    if (window.renderMathInElement) {
      try {
        renderMathInElement(el, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false
        });
      } catch(e) {}
    }
  }
};

window.exportSingleNotebookPdf = function(id) {
  const entries = getNotebookEntries();
  const entry = entries.find(e => e.id === id);
  if (!entry) return;
  exportSolutionToPdf(entry.markdown, entry.html || parseMarkdownToHtml(entry.markdown), entry.mode, entry.lang);
};

window.shareSingleNotebookWhatsapp = function(id) {
  const entries = getNotebookEntries();
  const entry = entries.find(e => e.id === id);
  if (!entry) return;
  shareSolutionOnWhatsapp(entry.markdown);
};

// Export All Notebook Entries to a Comprehensive PDF Worksheet
function exportAllNotebookToPdf() {
  const entries = getNotebookEntries();
  if (entries.length === 0) {
    alert("আপোনাৰ বহীত এতিয়ালৈকে কোনো সমাধান সংৰক্ষিত নাই।");
    return;
  }

  const printWindow = window.open('', '_blank', 'width=900,height=950');
  if (!printWindow) {
    window.print();
    return;
  }

  const currentDate = new Date().toLocaleDateString('as-IN', { year: 'numeric', month: 'long', day: 'numeric' });

  let itemsHtml = '';
  entries.forEach((item, index) => {
    const examLabel = item.mode === 'competitive' ? 'ADRE / APSC চৰ্টকাট' : 'SEBA / AHSEC বোৰ্ড';
    itemsHtml += `
      <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px; page-break-inside: avoid; background:#ffffff;">
        <div style="display:flex; justify-content:space-between; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
          <span style="font-weight: 700; color: #1e3a8a; font-size: 15px;">প্ৰশ্ন ${toAssameseDigits(index + 1)}: ${escapeHtml(item.query)}</span>
          <span style="font-size: 11px; background: #eff6ff; color: #1d4ed8; padding: 2px 8px; border-radius: 4px; font-weight: 600;">${examLabel}</span>
        </div>
        <div style="font-size: 14px; line-height: 1.6; color: #1e293b;">
          ${item.html || parseMarkdownToHtml(item.markdown)}
        </div>
        <div style="font-size: 11px; color: #94a3b8; text-align: right; margin-top: 8px;">
          সংৰক্ষণ তাৰিখ: ${item.dateStr || ''}
        </div>
      </div>
    `;
  });

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="as">
    <head>
      <meta charset="UTF-8">
      <title>Axomগণিত বহী - সম্পূৰ্ণ গণিত সংগ্ৰহ</title>
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          margin: 32px;
          color: #0f172a;
          line-height: 1.6;
        }
        .header {
          border-bottom: 3px solid #2563eb;
          padding-bottom: 14px;
          margin-bottom: 24px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .brand {
          font-size: 24px;
          font-weight: 800;
          color: #1d4ed8;
        }
        .meta {
          font-size: 12px;
          color: #64748b;
          text-align: right;
        }
        @media print {
          @page { margin: 12mm; }
        }
      </style>
      <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"><\/script>
      <script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"><\/script>
    </head>
    <body>
      <div class="header">
        <div>
          <div class="brand">Axomগণিত Pro — মোৰ গণিত বহী</div>
          <div style="font-size:13px; color:#475569;">পৰীক্ষাৰ বিশেষ পুনৰীক্ষণ সংগ্ৰহ (মুঠ ${toAssameseDigits(entries.length)} টা প্ৰশ্ন-সমাধান)</div>
        </div>
        <div class="meta">
          <div>মুদ্ৰণ তাৰিখ: ${currentDate}</div>
          <div>axomganit-chatbot.vercel.app</div>
        </div>
      </div>
      <div>
        ${itemsHtml}
      </div>
      <div style="margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 10px; font-size: 11px; color: #94a3b8; display:flex; justify-content:space-between;">
        <div>Axomগণিত AI — অসমৰ ছাত্ৰ-ছাত্ৰী আৰু পৰীক্ষাৰ্থীৰ সহায়ক</div>
        <div>পৃষ্ঠা ১</div>
      </div>
      <script>
        window.onload = function() {
          if (window.renderMathInElement) {
            window.renderMathInElement(document.body, {
              delimiters: [
                { left: '$$', right: '$$', display: true },
                { left: '$', right: '$', display: false }
              ],
              throwOnError: false
            });
          }
          setTimeout(() => { window.print(); }, 500);
        };
      <\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

function openNotebookModal() {
  if (!notebookModal) return;
  notebookModal.classList.add('active');
  renderNotebookList(activeNotebookFilter, notebookSearchInput ? notebookSearchInput.value : '');
}

function closeNotebookModal() {
  if (!notebookModal) return;
  notebookModal.classList.remove('active');
}

// Attach Notebook Modal Listeners
if (notebookBtn) {
  notebookBtn.addEventListener('click', openNotebookModal);
}
if (closeNotebookModalBtn) {
  closeNotebookModalBtn.addEventListener('click', closeNotebookModal);
}
if (notebookModal) {
  notebookModal.addEventListener('click', (e) => {
    if (e.target === notebookModal) closeNotebookModal();
  });
}
if (notebookSearchInput) {
  notebookSearchInput.addEventListener('input', (e) => {
    renderNotebookList(activeNotebookFilter, e.target.value);
  });
}
if (notebookFilterPills) {
  const pills = notebookFilterPills.querySelectorAll('.filter-pill');
  pills.forEach(pill => {
    pill.addEventListener('click', () => {
      pills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      activeNotebookFilter = pill.getAttribute('data-nfilter') || 'all';
      renderNotebookList(activeNotebookFilter, notebookSearchInput ? notebookSearchInput.value : '');
    });
  });
}
if (clearAllNotebookBtn) {
  clearAllNotebookBtn.addEventListener('click', clearAllNotebook);
}
if (exportAllNotebookBtn) {
  exportAllNotebookBtn.addEventListener('click', exportAllNotebookToPdf);
}

// -------------------------------------------------------------
// Feature 1: Interactive 2D Math Function Grapher Studio
// -------------------------------------------------------------
const graphModal = document.getElementById('graphModal');
const openGraphBtn = document.getElementById('openGraphBtn');
const keypadGraphChip = document.getElementById('keypadGraphChip');
const closeGraphModalBtn = document.getElementById('closeGraphModalBtn');
const graphFunctionInput = document.getElementById('graphFunctionInput');
const drawGraphBtn = document.getElementById('drawGraphBtn');
const graphCanvas = document.getElementById('graphCanvas');
const graphCanvasContainer = document.getElementById('graphCanvasContainer');
const graphCoordTooltip = document.getElementById('graphCoordTooltip');
const graphPresetsRow = document.getElementById('graphPresetsRow');
const graphZoomInBtn = document.getElementById('graphZoomInBtn');
const graphZoomOutBtn = document.getElementById('graphZoomOutBtn');
const graphResetViewBtn = document.getElementById('graphResetViewBtn');
const saveGraphPngBtn = document.getElementById('saveGraphPngBtn');

const insightZeroesVal = document.getElementById('insightZeroesVal');
const insightYIntVal = document.getElementById('insightYIntVal');
const insightTypeVal = document.getElementById('insightTypeVal');

let graphScale = 36; // Pixels per unit
let graphOriginX = 0; // Offset from center
let graphOriginY = 0;
let currentGraphFunctionStr = "x^2 - 4";
let compiledGraphFn = null;

function openGraphModal() {
  if (!graphModal) return;
  graphModal.classList.add('active');
  setTimeout(() => {
    initAndPlotGraph(graphFunctionInput ? graphFunctionInput.value : currentGraphFunctionStr);
  }, 100);
}

function closeGraphModal() {
  if (!graphModal) return;
  graphModal.classList.remove('active');
  if (graphCoordTooltip) graphCoordTooltip.style.display = 'none';
}

function openGraphStudioWithContext(query, solution) {
  let matchedEquation = null;
  const combined = (query + " " + solution);
  
  const m1 = combined.match(/([+-]?\d*x\^2\s*[+-]\s*\d*x\s*[+-]\s*\d+)/i);
  const m2 = combined.match(/(?:y|f\(x\))\s*=\s*([^,\n$]+)/i);
  const m3 = combined.match(/\$([^$]*(?:x\^2|sin|cos|tan|x³|x²)[^$]*)\$/i);

  if (m1) matchedEquation = m1[1];
  else if (m2) matchedEquation = m2[1];
  else if (m3) matchedEquation = m3[1];

  if (matchedEquation) {
    matchedEquation = matchedEquation.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
                                     .replace(/\\cdot/g, '*')
                                     .replace(/[{}\\]/g, '')
                                     .trim();
    if (graphFunctionInput) graphFunctionInput.value = matchedEquation;
    currentGraphFunctionStr = matchedEquation;
  }
  openGraphModal();
}

function compileMathFunction(exprStr) {
  let clean = exprStr.trim().toLowerCase();
  clean = clean.replace(/y\s*=\s*/g, '').replace(/f\(x\)\s*=\s*/g, '');
  clean = normalizeAssameseNumerals(clean);
  clean = clean.replace(/²/g, '^2').replace(/³/g, '^3');
  clean = clean.replace(/(\d)\s*([a-zA-Z(])/g, '$1*$2');
  clean = clean.replace(/\)\s*([a-zA-Z\d(])/g, ')*$1');
  clean = clean.replace(/x\s*\^?\s*2/g, '(x*x)');
  clean = clean.replace(/x\s*\^?\s*3/g, '(x*x*x)');
  clean = clean.replace(/\^/g, '**');
  clean = clean.replace(/\bsin\b/g, 'Math.sin');
  clean = clean.replace(/\bcos\b/g, 'Math.cos');
  clean = clean.replace(/\btan\b/g, 'Math.tan');
  clean = clean.replace(/\bsqrt\b/g, 'Math.sqrt');
  clean = clean.replace(/\babs\b/g, 'Math.abs');
  clean = clean.replace(/\bpi\b/g, 'Math.PI');
  clean = clean.replace(/π/g, 'Math.PI');

  return function(x) {
    try {
      const fn = new Function('x', 'Math', `return (${clean});`);
      const y = fn(x, Math);
      return (typeof y === 'number' && !isNaN(y) && isFinite(y)) ? y : NaN;
    } catch(e) {
      return NaN;
    }
  };
}

function initAndPlotGraph(exprStr) {
  if (!graphCanvas || !graphCanvasContainer) return;
  currentGraphFunctionStr = exprStr || "x^2 - 4";
  compiledGraphFn = compileMathFunction(currentGraphFunctionStr);

  const rect = graphCanvasContainer.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = rect.width || 600;
  const height = rect.height || 380;

  graphCanvas.width = width * dpr;
  graphCanvas.height = height * dpr;

  const ctx = graphCanvas.getContext('2d');
  ctx.resetTransform();
  ctx.scale(dpr, dpr);

  drawCoordinateSystemAndCurve(ctx, width, height);
  analyzeEquationInsights(currentGraphFunctionStr, compiledGraphFn);
}

function drawCoordinateSystemAndCurve(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);

  const cx = (w / 2) + graphOriginX;
  const cy = (h / 2) + graphOriginY;
  const scale = graphScale;

  // Background
  ctx.fillStyle = "#090d16";
  ctx.fillRect(0, 0, w, h);

  // Grid Lines
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";

  // Vertical grid lines
  const startX = Math.floor(-cx / scale);
  const endX = Math.ceil((w - cx) / scale);
  for (let u = startX; u <= endX; u++) {
    const x = cx + u * scale;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Horizontal grid lines
  const startY = Math.floor((cy - h) / scale);
  const endY = Math.ceil(cy / scale);
  for (let u = startY; u <= endY; u++) {
    const y = cy - u * scale;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Axes (X and Y)
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(148, 163, 184, 0.65)";
  
  // X Axis
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(w, cy);
  ctx.stroke();

  // Y Axis
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();

  // Axis Numbers
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  for (let u = startX; u <= endX; u++) {
    if (u === 0) continue;
    const x = cx + u * scale;
    if (x > 20 && x < w - 20) {
      ctx.fillText(toAssameseDigits(u), x, cy + 4);
    }
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let u = startY; u <= endY; u++) {
    if (u === 0) continue;
    const y = cy - u * scale;
    if (y > 15 && y < h - 15) {
      ctx.fillText(toAssameseDigits(u), cx - 6, y);
    }
  }

  // Origin label
  ctx.fillText("০", cx - 6, cy + 12);

  // Curve Drawing
  if (!compiledGraphFn) return;

  ctx.save();
  ctx.beginPath();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = "#38bdf8";
  ctx.shadowColor = "rgba(56, 189, 248, 0.75)";
  ctx.shadowBlur = 8;

  let started = false;
  const step = 1;
  for (let px = 0; px <= w; px += step) {
    const mathX = (px - cx) / scale;
    const mathY = compiledGraphFn(mathX);
    if (!isNaN(mathY) && isFinite(mathY)) {
      const py = cy - (mathY * scale);
      if (py >= -h && py <= h * 2) {
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      } else {
        started = false;
      }
    } else {
      started = false;
    }
  }
  ctx.stroke();
  ctx.restore();
}

function analyzeEquationInsights(exprStr, fn) {
  if (!fn) return;
  const raw = exprStr.toLowerCase();

  // Classify Type
  let type = "সাধাৰণ বক্ৰৰেখা (Function Curve)";
  if (/sin|cos|tan/.test(raw)) type = "ত্ৰিকোণমিতিক তৰঙ্গ (Trigonometric Wave)";
  else if (/\^2|²|\*x\*x/.test(raw)) type = "দ্বিঘাত পেৰাবলা (Quadratic Parabola)";
  else if (/\^3|³/.test(raw)) type = "ত্ৰিঘাত বক্ৰ (Cubic Curve)";
  else if (/1\/x/.test(raw)) type = "সমকোণী হাইপাৰব'লা (Hyperbola)";
  else if (/x/.test(raw) && !/\^|\*x/.test(raw)) type = "ৰৈখিক সৰলৰেখা (Linear Line)";

  if (insightTypeVal) insightTypeVal.textContent = type;

  // Y-intercept
  const y0 = fn(0);
  if (insightYIntVal) {
    insightYIntVal.textContent = (!isNaN(y0) && isFinite(y0)) 
      ? `(০, ${toAssameseDigits(Number(y0.toFixed(2)))})` 
      : 'নাই বা অনিৰ্দিষ্ট';
  }

  // Find approximate roots in [-10, 10]
  const roots = [];
  let prevX = -10;
  let prevY = fn(-10);
  for (let x = -9.95; x <= 10.05; x += 0.05) {
    const curY = fn(x);
    if (!isNaN(prevY) && !isNaN(curY)) {
      if ((prevY * curY <= 0) || Math.abs(curY) < 0.001) {
        const root = (x + prevX) / 2;
        if (!roots.some(r => Math.abs(r - root) < 0.2)) {
          roots.push(root);
        }
      }
    }
    prevX = x;
    prevY = curY;
  }

  if (insightZeroesVal) {
    if (roots.length > 0) {
      insightZeroesVal.textContent = roots.slice(0, 3).map(r => `x = ${toAssameseDigits(Number(r.toFixed(2)))}`).join(', ');
    } else {
      insightZeroesVal.textContent = 'বাস্তৱ মূল নাই (No Real Roots)';
    }
  }
}

// Coordinate Tooltip on Mouse Move or Touch
if (graphCanvas) {
  function handleCoordMove(e) {
    if (!compiledGraphFn || !graphCoordTooltip) return;
    const rect = graphCanvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const px = clientX - rect.left;
    const py = clientY - rect.top;

    const cx = (rect.width / 2) + graphOriginX;
    const cy = (rect.height / 2) + graphOriginY;
    const mathX = (px - cx) / graphScale;
    const mathY = compiledGraphFn(mathX);

    if (!isNaN(mathY) && isFinite(mathY)) {
      graphCoordTooltip.style.display = 'block';
      graphCoordTooltip.style.left = `${px}px`;
      graphCoordTooltip.style.top = `${py}px`;
      graphCoordTooltip.innerHTML = `x: ${toAssameseDigits(mathX.toFixed(2))}, y: ${toAssameseDigits(mathY.toFixed(2))}`;
    } else {
      graphCoordTooltip.style.display = 'none';
    }
  }

  graphCanvas.addEventListener('mousemove', handleCoordMove);
  graphCanvas.addEventListener('mouseleave', () => {
    if (graphCoordTooltip) graphCoordTooltip.style.display = 'none';
  });
  graphCanvas.addEventListener('touchmove', handleCoordMove, { passive: true });
}

// Preset chips click
if (graphPresetsRow) {
  const chips = graphPresetsRow.querySelectorAll('.graph-preset-chip');
  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      chips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const fn = chip.getAttribute('data-fn');
      if (graphFunctionInput) graphFunctionInput.value = fn;
      initAndPlotGraph(fn);
    });
  });
}

// Graph Studio Zoom & Actions
if (drawGraphBtn) {
  drawGraphBtn.addEventListener('click', () => {
    const expr = graphFunctionInput ? graphFunctionInput.value : "x^2 - 4";
    initAndPlotGraph(expr);
  });
}
if (graphFunctionInput) {
  graphFunctionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      initAndPlotGraph(graphFunctionInput.value);
    }
  });
}
if (graphZoomInBtn) {
  graphZoomInBtn.addEventListener('click', () => {
    graphScale = Math.min(graphScale * 1.25, 200);
    initAndPlotGraph(graphFunctionInput ? graphFunctionInput.value : currentGraphFunctionStr);
  });
}
if (graphZoomOutBtn) {
  graphZoomOutBtn.addEventListener('click', () => {
    graphScale = Math.max(graphScale * 0.8, 12);
    initAndPlotGraph(graphFunctionInput ? graphFunctionInput.value : currentGraphFunctionStr);
  });
}
if (graphResetViewBtn) {
  graphResetViewBtn.addEventListener('click', () => {
    graphScale = 36;
    graphOriginX = 0;
    graphOriginY = 0;
    initAndPlotGraph(graphFunctionInput ? graphFunctionInput.value : currentGraphFunctionStr);
  });
}
if (saveGraphPngBtn && graphCanvas) {
  saveGraphPngBtn.addEventListener('click', () => {
    const dataUrl = graphCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `axomganit_graph_${Date.now()}.png`;
    a.click();
  });
}

if (openGraphBtn) openGraphBtn.addEventListener('click', openGraphModal);
if (keypadGraphChip) keypadGraphChip.addEventListener('click', openGraphModal);
if (closeGraphModalBtn) closeGraphModalBtn.addEventListener('click', closeGraphModal);
if (graphModal) {
  graphModal.addEventListener('click', (e) => {
    if (e.target === graphModal) closeGraphModal();
  });
}

// -------------------------------------------------------------
// Feature 2: Practice 3 Similar Problems Generator
// -------------------------------------------------------------
async function generateSimilarPracticeProblems(originalQuery, solutionText) {
  const promptText = `তলত উল্লেখ কৰা সমাধানটোৰ ভিত্তিত একে স্তৰ আৰু একে সূত্ৰ প্ৰয়োগ হোৱা ৩ টা নতুন অনুৰূপ অনুশীলন প্ৰশ্ন (3 Similar Practice Problems) প্ৰস্তুত কৰক।

পূৰ্বৰ প্ৰশ্ন:
"${originalQuery}"

নিৰ্দেশাৱলী:
১. প্ৰশ্ন ১, ২, আৰু ৩ পৃথককৈ স্পষ্ট অসমীয়াত লিখক।
২. প্ৰতিটো প্ৰশ্নৰ বাবে এটা সংকেত (💡 Hint) দিয়ক।
৩. শিক্ষাৰ্থীয়ে নিজে চেষ্টা কৰাৰ পাছত মিলাই চাব পৰাকৈ শেষত উত্তৰ-সংকেত (🔑 Answer Keys) যোগ কৰক।
৪. KaTeX গণিত সংৰূপ ($ ... $) ব্যৱহাৰ কৰক।`;

  appendUserMessage(`🎯 "${originalQuery.slice(0, 48)}..."-ৰ ওপৰত ৩ টা অনুৰূপ অনুশীলন প্ৰশ্ন দিয়ক`);
  const indicatorId = appendTypingIndicator();

  const isStaticHost = (window.location.hostname.includes('github.io') || window.location.protocol === 'file:') && !backendApiUrl;

  try {
    let result;
    if (isStaticHost && userApiKey) {
      result = await solveDirectClientGemini(promptText);
    } else {
      try {
        result = await solveViaBackendText(promptText);
      } catch (backendErr) {
        if (userApiKey) {
          result = await solveDirectClientGemini(promptText);
        } else {
          result = generateOfflinePracticeProblems(originalQuery);
        }
      }
    }
    removeTypingIndicator(indicatorId);
    appendBotMessage(result, {
      query: `অনুশীলন প্ৰশ্ন: ${originalQuery.slice(0, 60)}`,
      isSolution: true,
      mode: currentMode,
      lang: currentLang
    });
  } catch (err) {
    removeTypingIndicator(indicatorId);
    const fallback = generateOfflinePracticeProblems(originalQuery);
    appendBotMessage(fallback, {
      query: `অনুশীলন প্ৰশ্ন: ${originalQuery.slice(0, 60)}`,
      isSolution: true,
      mode: currentMode,
      lang: currentLang
    });
  }
}

// Local Deterministic Practice Problems Fallback
function generateOfflinePracticeProblems(query) {
  const clean = normalizeAssameseNumerals(query).toLowerCase();
  
  if (/কাম|দিন|সময়|time\s*and\s*work/i.test(clean)) {
    return `### 🎯 অনুৰূপ ৩ টা অনুশীলন প্ৰশ্ন (Time & Work):

**প্ৰশ্ন ১:** ৰাম আৰু শ্যামে এটা কাম ক্ৰমে ১৫ দিন আৰু ২০ দিনত কৰিব পাৰে। দুয়োজনে একেলগে কামটো আৰম্ভ কৰিলে কামটো সম্পূৰ্ণ হ'বলৈ কিমান দিন লাগিব?
- 💡 **সংকেত:** মুঠ কাম $= \\text{LCM}(15, 20) = 60$ একক। মুঠ ক্ষমতা $= 4 + 3 = 7$ একক/দিন।
- 🔑 **উত্তৰ:** $8 \\frac{4}{7}$ দিন।

---

**প্ৰশ্ন ২:** $P$-এ এটা কাম ১০ দিনত কৰে আৰু $Q$-এ সেই কামটো ১৫ দিনত কৰে। দুয়োজনে একেলগে ৪ দিন কাম কৰাৰ পাছত বাকী কিমান অংশ কাম বাকী থাকিব?
- 💡 **সংকেত:** ১ দিনৰ কাম $= \\frac{1}{10} + \\frac{1}{15} = \\frac{1}{6}$। ৪ দিনৰ কাম $= \\frac{4}{6} = \\frac{2}{3}$।
- 🔑 **উত্তৰ:** $\\frac{1}{3}$ অংশ কাম বাকী থাকিব।

---

**প্ৰশ্ন ৩:** এটা পানীৰ টেংকী পাইপ A-ই ১২ ঘণ্টাত আৰু পাইপ B-ই ১৬ ঘণ্টাত পূৰ্ণ কৰিব পাৰে। দুয়োটা পাইপ একেলগে খুলি দিলে টেংকীটো কিমান সময়ত সম্পূৰ্ণ ভৰ্তি হ'ব?
- 💡 **সংকেত:** সময় $= \\frac{A \\times B}{A + B} = \\frac{12 \\times 16}{12 + 16}$।
- 🔑 **উত্তৰ:** ৬ ঘণ্টা ৬/৭ মিনিট (বা $6 \\frac{6}{7}$ ঘণ্টা)।`;
  }

  if (/দ্বিঘাত|quadratic|x\^2|x²|মূল/i.test(clean)) {
    return `### 🎯 অনুৰূপ ৩ টা অনুশীলন প্ৰশ্ন (Quadratic Equations):

**প্ৰশ্ন ১:** সমীকৰণটোৰ মূল দুটা নিৰ্ণয় কৰক: $$x^2 - 7x + 12 = 0$$
- 💡 **সংকেত:** উৎপাদক বিশ্লেষণ কৰক: $(-3) + (-4) = -7$ আৰু $(-3) \\times (-4) = 12$।
- 🔑 **উত্তৰ:** $x = 3$ বা $x = 4$।

---

**প্ৰশ্ন ২:** $$2x^2 + 5x - 3 = 0$$ দ্বিঘাত সমীকৰণৰ ভেদনিৰূপক $D$ আৰু মূলৰ প্ৰকৃতি নিৰ্ণয় কৰক।
- 💡 **সংকেত:** $D = b^2 - 4ac = 5^2 - 4(2)(-3) = 25 + 24 = 49 > 0$।
- 🔑 **উত্তৰ:** মূল দুটা বাস্তৱ আৰু অসমান ($x = \\frac{1}{2}, -3$)।

---

**প্ৰশ্ন ৩:** যদি $x^2 - kx + 9 = 0$ সমীকৰণৰ মূল দুটা বাস্তৱ আৰু সমান হয়, তেন্তে $k$-ৰ মান কিমান?
- 💡 **সংকেত:** সমান মূলৰ বাবে $D = b^2 - 4ac = 0 \\implies k^2 - 36 = 0$।
- 🔑 **উত্তৰ:** $k = \\pm 6$।`;
  }

  return `### 🎯 অনুৰূপ ৩ টা অনুশীলন প্ৰশ্ন (Practice Set):

**প্ৰশ্ন ১:** একে সূত্ৰ প্ৰয়োগ কৰি সমাধান কৰক:
যদি এটা সংখ্যাৰ ২০% আন এটা সংখ্যাৰ ৩০% ৰ সমান হয়, তেন্তে সংখ্যা দুটাৰ অনুপাত কিমান?
- 💡 **সংকেত:** $20\\% \\times A = 30\\% \\times B \\implies \\frac{A}{B} = \\frac{30}{20}$।
- 🔑 **উত্তৰ:** $3 : 2$।

---

**প্ৰশ্ন ২:** ₹১২,০০০ টকাৰ ওপৰত বাৰ্ষিক ১২% সৰল সূতৰ হাৰত ৩ বছৰৰ সূত কিমান হ'ব?
- 💡 **সংকেত:** $\\text{SI} = \\frac{P \\times R \\times T}{100}$।
- 🔑 **উত্তৰ:** ₹৪,৩২০ টকা।

---

**প্ৰশ্ন ৩:** এখন গাড়ীয়ে ৬০ কিমি/ঘণ্টা বেগেৰে গৈ এটা নিৰ্দিষ্ট দূৰত্ব ৪ ঘণ্টাত অতিক্ৰম কৰে। একে দূৰত্ব ৩ ঘণ্টাত যাবলৈ গাড়ীখনৰ বেগ কিমান হ'ব লাগিব?
- 💡 **সংকেত:** দূৰত্ব $= 60 \\times 4 = 240$ কিমি। নতুন বেগ $= \\frac{240}{3}$।
- 🔑 **উত্তৰ:** ৮০ কিমি/ঘণ্টা।`;
}

// -------------------------------------------------------------
// Feature 2: Text-to-Speech (TTS / পঢ়ি শুনাওক) Engine
// -------------------------------------------------------------
let currentTtsAudio = null;
let currentTtsBtn = null;

function stopCurrentSpeech() {
  if (currentTtsAudio) {
    try {
      currentTtsAudio.pause();
      currentTtsAudio.currentTime = 0;
    } catch(e) {}
    currentTtsAudio = null;
  }
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  if (currentTtsBtn) {
    currentTtsBtn.classList.remove('speaking');
    currentTtsBtn.innerHTML = `<span>🔊</span> শুনক`;
    currentTtsBtn = null;
  }
}

function cleanMathForSpeech(text) {
  let s = text;
  s = s.replace(/#+\s*/g, '');
  s = s.replace(/\*\*(.*?)\*\*/g, '$1');
  s = s.replace(/\*(.*?)\*/g, '$1');
  s = s.replace(/`([^`]+)`/g, '$1');
  
  // Math symbols to spoken Assamese words
  s = s.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 হৰণ $2');
  s = s.replace(/\\sqrt\{([^}]+)\}/g, '$1 ৰ বৰ্গমূল');
  s = s.replace(/\\times/g, ' পূৰণ ');
  s = s.replace(/\\pm/g, ' যোগ বা বিয়োগ ');
  s = s.replace(/\\le/g, ' তকৈ সৰু বা সমান ');
  s = s.replace(/\\ge/g, ' তকৈ ডাঙৰ বা সমান ');
  s = s.replace(/\\ne/g, ' অসমান ');
  s = s.replace(/\\approx/g, ' প্ৰায় ');
  s = s.replace(/\$\$/g, ' ');
  s = s.replace(/\$/g, ' ');
  s = s.replace(/x\^2|x²/gi, ' x স্কোৱাৰ ');
  s = s.replace(/x\^3|x³/gi, ' x কিউব ');
  s = s.replace(/=/g, ' সমান ');
  s = s.replace(/\+/g, ' যোগ ');
  s = s.replace(/-/g, ' বিয়োগ ');
  s = s.replace(/\//g, ' হৰণ ');
  s = s.replace(/\*/g, ' পূৰণ ');
  s = s.replace(/[%]/g, ' শতাংশ ');

  s = s.replace(/[{}\\_\[\]]/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

async function toggleSpeechSynthesis(rawText, btn) {
  // If already playing this button, toggle stop
  if (currentTtsBtn === btn) {
    stopCurrentSpeech();
    return;
  }

  // Stop any ongoing speech
  stopCurrentSpeech();

  const spokenText = cleanMathForSpeech(rawText);
  if (!spokenText) return;

  btn.classList.add('speaking');
  btn.innerHTML = `<span>⏳</span> লোড হৈছে...`;
  currentTtsBtn = btn;

  // 1. First Priority: Authentic Assamese Neural Audio Stream via /api/tts
  try {
    const snippet = spokenText.slice(0, 240);
    const ttsUrl = getApiEndpoint('/api/tts') + '?text=' + encodeURIComponent(snippet);
    const audio = new Audio(ttsUrl);
    currentTtsAudio = audio;

    audio.onplay = () => {
      btn.innerHTML = `<span>⏹️</span> বন্ধ কৰক`;
    };
    audio.onended = () => {
      stopCurrentSpeech();
    };
    audio.onerror = (e) => {
      console.warn("Server TTS audio error, falling back to browser speech:", e);
      fallbackBrowserSpeech(spokenText, btn);
    };

    await audio.play();
  } catch (err) {
    console.warn("Could not play neural TTS audio:", err);
    fallbackBrowserSpeech(spokenText, btn);
  }
}

function fallbackBrowserSpeech(spokenText, btn) {
  if (!('speechSynthesis' in window)) {
    stopCurrentSpeech();
    alert("আপোনাৰ ব্ৰাউজাৰত Voice Speech Synthesis সুবিধা উপলব্ধ নহয়।");
    return;
  }

  const utter = new SpeechSynthesisUtterance(spokenText);
  utter.rate = 0.88; // Slower cadence for clearer Eastern cadence
  utter.pitch = 0.95;

  const voices = window.speechSynthesis.getVoices() || [];
  // Prioritize Bengali (bn-IN/bn-BD) which shares Eastern Indo-Aryan phonetics with Assamese
  const preferredVoice = voices.find(v => v.lang.startsWith('as') || v.lang.startsWith('bn'))
                      || voices.find(v => v.lang.startsWith('hi') || v.lang.includes('IN'))
                      || voices[0];
  if (preferredVoice) utter.voice = preferredVoice;

  utter.onstart = () => {
    btn.classList.add('speaking');
    btn.innerHTML = `<span>⏹️</span> বন্ধ কৰক`;
    currentTtsBtn = btn;
  };
  utter.onend = () => {
    stopCurrentSpeech();
  };
  utter.onerror = () => {
    stopCurrentSpeech();
  };

  window.speechSynthesis.speak(utter);
}

// -------------------------------------------------------------
// Feature 1: Exam Countdown & Daily Math Challenge Engine
// -------------------------------------------------------------
const hslcDaysEl = document.getElementById('hslcDays');
const ahsecDaysEl = document.getElementById('ahsecDays');
const adreDaysEl = document.getElementById('adreDays');
const apscDaysEl = document.getElementById('apscDays');

const challengeModal = document.getElementById('challengeModal');
const dailyChallengeBtn = document.getElementById('dailyChallengeBtn');
const closeChallengeModalBtn = document.getElementById('closeChallengeModalBtn');
const challengeDateStrEl = document.getElementById('challengeDateStr');
const challengeCategoryTagEl = document.getElementById('challengeCategoryTag');
const challengeQuestionTextEl = document.getElementById('challengeQuestionText');
const challengeOptionsGrid = document.getElementById('challengeOptionsGrid');
const challengeFeedbackBox = document.getElementById('challengeFeedbackBox');
const sendChallengeToChatBtn = document.getElementById('sendChallengeToChatBtn');
const challengeNextBtn = document.getElementById('challengeNextBtn');

// 7 Rotating Daily Challenge Questions (by day of week: 0 to 6)
const dailyChallengesList = [
  {
    dayName: "দেওবাৰ",
    category: "⚡ ADRE Grade III/IV • লাভ আৰু লোকচান (Shortcut Trick)",
    question: "এজন ব্যৱসায়ীয়ে এটা টেবুল ২০% লাভত বিক্ৰী কৰিলে। যদি তেওঁ বস্তুতো ২০% কম দামত কিনি ₹২০ টকা কম দামত বিক্ৰী কৰিলেহেঁতেন, তেন্তে তেওঁৰ ২৫% লাভ হ'লহেঁতেন। টেবুলখনৰ ক্ৰয়মূল্য কিমান?",
    options: ["₹১০০", "₹১২০", "₹১৫০", "₹২০০"],
    correctIndex: 0,
    formula: "ধৰক CP = 100x। SP₁ = 120x। নতুন CP = 80x। নতুন SP = 80x × 1.25 = 100x। পাৰ্থক্য = 120x - 100x = 20x = 20।",
    shortcut: "20x = ₹20 ⟹ x = 1। সেয়েহে ক্ৰয়মূল্য CP = 100x = ₹১০০ টকা।"
  },
  {
    dayName: "সোমবাৰ",
    category: "🎓 SEBA HSLC Class 10 • দ্বিঘাত সমীকৰণ",
    question: "যদি $2x^2 - 8x + k = 0$ সমীকৰণটোৰ মূল দুটা সমান (Equal Real Roots) হয়, তেন্তে $k$-ৰ মান কিমান হ'ব?",
    options: ["৪", "৬", "৮", "১২"],
    correctIndex: 2,
    formula: "সমান মূলৰ বাবে ভেদনিৰূপক $D = b^2 - 4ac = 0$",
    shortcut: "$(-8)^2 - 4(2)(k) = 0 \\implies 64 - 8k = 0 \\implies 8k = 64 \\implies k = 8$।"
  },
  {
    dayName: "মঙলবাৰ",
    category: "🏛️ APSC CCE CSAT • বিন্যাস আৰু ক্ৰম (Permutations)",
    question: "'GUWAHATI' শব্দটোৰ আখৰসমূহৰ পৰা স্বৰবৰ্ণ (Vowels) কেইটা সদায় একেলগে ৰাখি মুঠ কিমানটা নতুন শব্দ গঠন কৰিব পাৰি?",
    options: ["৩৬০", "৭২০", "১০৮০", "১৪৪০"],
    correctIndex: 1,
    formula: "মুঠ গোট = (ব্যঞ্জনবৰ্ণ + ১ টা স্বৰবৰ্ণ গোট)! / পুনৰাবৃত্তি!",
    shortcut: "GUWAHATI ত স্বৰবৰ্ণ: U, A, A, I (৪ টা য'ত A আহিছে ২ বাৰ)। ব্যঞ্জনবৰ্ণ: G, W, H, T (৪ টা)। গোট = (4 + 1)! = 5! = 120। স্বৰবৰ্ণ বিন্যাস = 4! / 2! = 12। মুঠ = 120 × (12 / 2) = ৭২০ টা।"
  },
  {
    dayName: "বুধবাৰ",
    category: "⚡ ADRE Grade III/IV • সময় আৰু কাম (Work & Pipes)",
    question: "A আৰু B-য়ে মিলি এটা কাম ৬ দিনত কৰে। অকলে A-ই কামটো ৯ দিনত কৰিব পাৰে। অকলে B-ক কামটো শেষ কৰিবলৈ কিমান দিন লাগিব?",
    options: ["১২ দিন", "১৫ দিন", "১৮ দিন", "২৪ দিন"],
    correctIndex: 2,
    formula: "B-ৰ সময় = (A × মুঠ সময়) / (A - মুঠ সময়)",
    shortcut: "মুঠ কাম LCM(6, 9) = 18 একক। (A+B)-ৰ ক্ষমতা = 3, A-ৰ ক্ষমতা = 2। B-ৰ ক্ষমতা = 3 - 2 = 1 একক/দিন। দিন = 18 / 1 = ১৮ দিন।"
  },
  {
    dayName: "বৃহস্পতিবাৰ",
    category: "🔬 AHSEC Class 12 • কলন গণিত (Calculus)",
    question: "$$\\lim_{x \\to 0} \\frac{\\sin(5x)}{3x}$$ ৰ মান নিৰ্ণয় কৰক।",
    options: ["3/5", "5/3", "1", "0"],
    correctIndex: 1,
    formula: "প্ৰমিত সীমা: $\\lim_{\\theta \\to 0} \\frac{\\sin\\theta}{\\theta} = 1$",
    shortcut: "$$\\frac{\\sin(5x)}{3x} = \\frac{5}{3} \\times \\frac{\\sin(5x)}{5x} \\implies \\frac{5}{3} \\times 1 = \\frac{5}{3}$$।"
  },
  {
    dayName: "শুক্ৰবাৰ",
    category: "⚡ ADRE Grade III/IV • বয়স আৰু অনুপাত",
    question: "পিতৃ আৰু পুত্ৰৰ বৰ্তমান বয়সৰ অনুপাত ৭ : ২। ১০ বছৰৰ পাছত তেওঁলোকৰ বয়সৰ অনুপাত ৯ : ৪ হ'ব। পিতৃৰ বৰ্তমান বয়স কিমান?",
    options: ["২৮ বছৰ", "৩৫ বছৰ", "৪২ বছৰ", "৪৯ বছৰ"],
    correctIndex: 1,
    formula: "অনুপাত পাৰ্থক্য পদ্ধতি: (9-7) = 2 একক = 10 বছৰ ⟹ 1 একক = 5 বছৰ।",
    shortcut: "পিতৃৰ বৰ্তমান বয়স = 7 × 5 = ৩৫ বছৰ। পুত্ৰৰ বৰ্তমান বয়স = 2 × 5 = ১০ বছৰ।"
  },
  {
    dayName: "শনিবাৰ",
    category: "🎓 SEBA HSLC Class 10 • সমান্তৰ প্ৰগতি (AP)",
    question: "$$3, 8, 13, 18, \\dots$$ সমান্তৰ প্ৰগতিটোৰ কোনটো পদ ৭৮ হ'ব?",
    options: ["১৪ তম", "১৫ তম", "১৬ তম", "১৭ তম"],
    correctIndex: 2,
    formula: "$a_n = a + (n - 1)d$",
    shortcut: "$a = 3, d = 5$। $78 = 3 + (n-1)5 \\implies 75 = (n-1)5 \\implies n-1 = 15 \\implies n = 16$ তম পদ।"
  }
];

function initExamCountdowns() {
  const now = new Date();
  const currentYear = now.getFullYear();

  let hslcTarget = new Date(currentYear, 1, 15);
  if (hslcTarget < now) hslcTarget = new Date(currentYear + 1, 1, 15);

  let ahsecTarget = new Date(currentYear, 1, 22);
  if (ahsecTarget < now) ahsecTarget = new Date(currentYear + 1, 1, 22);

  let adreTarget = new Date(currentYear, 10, 28);
  if (adreTarget < now) adreTarget = new Date(currentYear + 1, 10, 28);

  let apscTarget = new Date(currentYear, 2, 25);
  if (apscTarget < now) apscTarget = new Date(currentYear + 1, 2, 25);

  function getDays(target) {
    const diff = target.getTime() - now.getTime();
    return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  if (hslcDaysEl) hslcDaysEl.textContent = toAssameseDigits(getDays(hslcTarget)) + ' দিন';
  if (ahsecDaysEl) ahsecDaysEl.textContent = toAssameseDigits(getDays(ahsecTarget)) + ' দিন';
  if (adreDaysEl) adreDaysEl.textContent = toAssameseDigits(getDays(adreTarget)) + ' দিন';
  if (apscDaysEl) apscDaysEl.textContent = toAssameseDigits(getDays(apscTarget)) + ' দিন';
}

function openDailyChallengeModal() {
  if (!challengeModal) return;
  const now = new Date();
  const dayIdx = now.getDay();
  const challenge = dailyChallengesList[dayIdx] || dailyChallengesList[0];

  if (challengeDateStrEl) {
    challengeDateStrEl.textContent = now.toLocaleDateString('as-IN', { weekday: 'long', day: 'numeric', month: 'short' });
  }
  if (challengeCategoryTagEl) {
    challengeCategoryTagEl.textContent = challenge.category;
  }
  if (challengeQuestionTextEl) {
    challengeQuestionTextEl.textContent = challenge.question;
  }

  if (challengeOptionsGrid) {
    challengeOptionsGrid.innerHTML = '';
    challenge.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.className = 'pyq-option-btn';
      btn.innerHTML = `<span class="opt-label">${String.fromCharCode(65 + idx)}</span> <span>${escapeHtml(opt)}</span>`;
      btn.onclick = () => handleChallengeAnswer(idx, challenge, btn);
      challengeOptionsGrid.appendChild(btn);
    });
  }

  if (challengeFeedbackBox) {
    challengeFeedbackBox.style.display = 'none';
    challengeFeedbackBox.innerHTML = '';
  }
  if (challengeNextBtn) {
    challengeNextBtn.style.display = 'none';
  }

  challengeModal.classList.add('active');
  if (window.renderMathInElement) {
    renderMathInElementSafely(challengeModal);
  }
}

function handleChallengeAnswer(chosenIdx, challenge, clickedBtn) {
  const allBtns = challengeOptionsGrid.querySelectorAll('.pyq-option-btn');
  allBtns.forEach(b => b.disabled = true);

  const isCorrect = chosenIdx === challenge.correctIndex;

  if (isCorrect) {
    clickedBtn.classList.add('correct');
    updateDailyStreak();
    if (challengeFeedbackBox) {
      challengeFeedbackBox.style.display = 'block';
      challengeFeedbackBox.style.background = 'rgba(16, 185, 129, 0.15)';
      challengeFeedbackBox.style.border = '1px solid rgba(16, 185, 129, 0.4)';
      challengeFeedbackBox.style.color = '#10b981';
      challengeFeedbackBox.innerHTML = `
        <div style="font-weight:700; font-size:0.95rem; margin-bottom:4px;">🎉 অতি সুন্দৰ! শুদ্ধ উত্তৰ (+১ দিন Streak বোনাছ!)</div>
        <div style="color:var(--text-main); font-size:0.85rem;"><strong>সূত্ৰ/চৰ্টকাট:</strong> ${challenge.shortcut}</div>
      `;
    }
  } else {
    clickedBtn.classList.add('wrong');
    const correctBtn = allBtns[challenge.correctIndex];
    if (correctBtn) correctBtn.classList.add('correct');

    if (challengeFeedbackBox) {
      challengeFeedbackBox.style.display = 'block';
      challengeFeedbackBox.style.background = 'rgba(239, 68, 68, 0.15)';
      challengeFeedbackBox.style.border = '1px solid rgba(239, 68, 68, 0.4)';
      challengeFeedbackBox.style.color = '#ef4444';
      challengeFeedbackBox.innerHTML = `
        <div style="font-weight:700; font-size:0.95rem; margin-bottom:4px;">উত্তৰ ভুল হ'ল। শুদ্ধ উত্তৰ: <strong>${challenge.options[challenge.correctIndex]}</strong></div>
        <div style="color:var(--text-main); font-size:0.85rem;"><strong>চৰ্টকাট ব্যাখ্যা:</strong> ${challenge.shortcut}</div>
      `;
    }
  }

  if (challengeNextBtn) {
    challengeNextBtn.style.display = 'inline-flex';
    challengeNextBtn.onclick = () => {
      closeDailyChallengeModal();
    };
  }

  if (window.renderMathInElement) {
    renderMathInElementSafely(challengeFeedbackBox);
  }
}

function closeDailyChallengeModal() {
  if (challengeModal) challengeModal.classList.remove('active');
}

if (dailyChallengeBtn) dailyChallengeBtn.addEventListener('click', openDailyChallengeModal);
if (closeChallengeModalBtn) closeChallengeModalBtn.addEventListener('click', closeDailyChallengeModal);
if (challengeModal) {
  challengeModal.addEventListener('click', (e) => {
    if (e.target === challengeModal) closeDailyChallengeModal();
  });
}
if (sendChallengeToChatBtn) {
  sendChallengeToChatBtn.addEventListener('click', () => {
    const now = new Date();
    const challenge = dailyChallengesList[now.getDay()] || dailyChallengesList[0];
    closeDailyChallengeModal();
    chatInput.value = challenge.question.replace(/\$/g, '');
    chatInput.focus();
    handleSend();
  });
}

// More Tools Dropdown Menu
function initMoreToolsMenu() {
  const moreToolsBtn = document.getElementById('moreToolsBtn');
  const moreToolsDropdown = document.getElementById('moreToolsDropdown');
  const menuItemNotebook = document.getElementById('menuItemNotebook');
  const menuItemQuiz = document.getElementById('menuItemQuiz');
  const menuItemGraph = document.getElementById('menuItemGraph');
  const menuItemSettings = document.getElementById('menuItemSettings');

  if (moreToolsBtn && moreToolsDropdown) {
    moreToolsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isExpanded = moreToolsDropdown.classList.toggle('show');
      moreToolsBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
    });

    const handleOutsideClick = (e) => {
      if (!moreToolsDropdown.contains(e.target) && !moreToolsBtn.contains(e.target)) {
        moreToolsDropdown.classList.remove('show');
        moreToolsBtn.setAttribute('aria-expanded', 'false');
      }
    };
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('pointerdown', handleOutsideClick);

    if (menuItemNotebook) {
      menuItemNotebook.addEventListener('click', () => {
        moreToolsDropdown.classList.remove('show');
        moreToolsBtn.setAttribute('aria-expanded', 'false');
        if (notebookBtn) notebookBtn.click();
      });
    }
    if (menuItemQuiz) {
      menuItemQuiz.addEventListener('click', () => {
        moreToolsDropdown.classList.remove('show');
        moreToolsBtn.setAttribute('aria-expanded', 'false');
        if (openQuizBtn) openQuizBtn.click();
      });
    }
    if (menuItemGraph) {
      menuItemGraph.addEventListener('click', () => {
        moreToolsDropdown.classList.remove('show');
        moreToolsBtn.setAttribute('aria-expanded', 'false');
        if (openGraphBtn) openGraphBtn.click();
      });
    }
    if (menuItemSettings) {
      menuItemSettings.addEventListener('click', () => {
        moreToolsDropdown.classList.remove('show');
        moreToolsBtn.setAttribute('aria-expanded', 'false');
        if (settingsBtn) settingsBtn.click();
      });
    }
  }
}

// -------------------------------------------------------------
// Multi-Question Sheet Auto-Detector (Feature C)
// -------------------------------------------------------------
function initMultiQuestionDetector() {
  const detectBtn = document.getElementById('detectMultiQuestionsBtn');
  if (!detectBtn) return;

  detectBtn.addEventListener('click', async () => {
    if (!selectedImageBase64) return;
    const originalText = detectBtn.innerHTML;
    detectBtn.disabled = true;
    detectBtn.innerHTML = `<span>⏳</span> স্কেন হৈ আছে...`;

    try {
      const res = await fetch(getApiEndpoint('/api/detect-questions'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: selectedImageBase64,
          mimeType: selectedImageMime,
          userApiKey: userApiKey
        })
      });

      if (!res.ok) {
        throw new Error('প্ৰশ্ন চিনাক্তকৰণত বিফল হ\'ল।');
      }

      const data = await res.json();
      if (data && data.isMultiQuestion && Array.isArray(data.questions) && data.questions.length > 1) {
        let listHtml = '';
        data.questions.forEach((q, idx) => {
          listHtml += `
            <button type="button" class="multi-q-btn" onclick="window.selectMultiQuestion(${idx})">
              <span class="multi-q-badge">${q.number || `প্ৰশ্ন ${idx+1}`}</span>
              <span class="multi-q-text">${escapeHtml(q.snippet || q.fullText || `প্ৰশ্ন ${idx+1}`)}</span>
            </button>
          `;
        });

        window._detectedQuestions = data.questions;
        window._detectedImage = selectedImageBase64;
        window._detectedMime = selectedImageMime;

        const cardHtml = `
          <div class="multi-q-card">
            <div class="multi-q-header">
              <span>📋</span> ছবিত <strong>${data.count} টা প্ৰশ্ন</strong> চিনাক্ত কৰা হৈছে!
            </div>
            <div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:8px;">
              নিৰ্দিষ্ট প্ৰশ্নটোত ক্লিক কৰক, AI-এ কেৱল সেইটো সমাধান কৰিব:
            </div>
            <div class="multi-q-list">
              ${listHtml}
              <button type="button" class="multi-q-btn" style="border-style:dashed; border-color:var(--accent);" onclick="window.selectMultiQuestion(-1)">
                <span class="multi-q-badge" style="background:rgba(59,130,246,0.2); color:#60a5fa;">সকলো</span>
                <span class="multi-q-text">সমগ্ৰ ছবিৰ সকলো প্ৰশ্ন সমাধান কৰক</span>
              </button>
            </div>
          </div>
        `;
        appendBotMessage(cardHtml);
      } else {
        appendBotMessage("ℹ️ ছবিত ১ টা মূল প্ৰশ্ন চিনাক্ত কৰা হৈছে। সমাধানৰ বাবে 'পঠিয়াওক' বুটামত ক্লিক কৰক বা প্ৰশ্ন লিখক।");
      }
    } catch (err) {
      console.warn("Multi-question detect failed:", err);
      appendBotMessage(`⚠️ বহু-প্ৰশ্ন স্কেনত সমস্যা হৈছে: ${err.message || 'Error'}`);
    } finally {
      detectBtn.disabled = false;
      detectBtn.innerHTML = originalText;
    }
  });
}

window.selectMultiQuestion = function(index) {
  if (!window._detectedQuestions) return;
  if (index === -1) {
    chatInput.value = "ছবিত থকা সকলো প্ৰশ্ন ধাপে ধাপে সমাধান কৰক";
    handleSend();
    return;
  }
  const q = window._detectedQuestions[index];
  if (q) {
    chatInput.value = `${q.number}: ${q.fullText || q.snippet}`;
    handleSend();
  }
};

// Keyboard Accessibility & Modal Management
function initKeyboardA11y() {
  function updateBodyModalLock() {
    const activeModals = document.querySelectorAll('.modal-overlay.active');
    if (activeModals.length > 0) {
      document.body.classList.add('modal-open');
    } else {
      document.body.classList.remove('modal-open');
    }
  }

  // Observe active class mutations on modals to sync body scroll lock
  const modalObserver = new MutationObserver(() => {
    updateBodyModalLock();
  });
  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modalObserver.observe(modal, { attributes: true, attributeFilter: ['class'] });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const moreToolsDropdown = document.getElementById('moreToolsDropdown');
      const moreToolsBtn = document.getElementById('moreToolsBtn');
      if (moreToolsDropdown && moreToolsDropdown.classList.contains('show')) {
        moreToolsDropdown.classList.remove('show');
        if (moreToolsBtn) moreToolsBtn.setAttribute('aria-expanded', 'false');
        return;
      }
      const activeModals = document.querySelectorAll('.modal-overlay.active');
      if (activeModals.length > 0) {
        const topModal = activeModals[activeModals.length - 1];
        topModal.classList.remove('active');
        if (topModal.id === 'cropperModal' && typeof closeCropperModal === 'function') {
          closeCropperModal();
        }
        updateBodyModalLock();
      }
    }
  });
}

// CDN Resilience Check
function initCdnHealthCheck() {
  const missing = [];
  if (typeof katex === 'undefined') missing.push('KaTeX (Math Formula Renderer)');
  if (typeof Cropper === 'undefined') missing.push('Cropper.js (Image Cropper)');
  if (typeof math === 'undefined') missing.push('Math.js (Deterministic Math Engine)');

  if (missing.length > 0) {
    console.warn('[AxomGanit] CDN resources unavailable:', missing);
    const banner = document.createElement('div');
    banner.id = 'cdnWarningBanner';
    banner.setAttribute('role', 'alert');
    banner.style.cssText = 'position:fixed; bottom:20px; left:50%; transform:translateX(-50%); background:#ef4444; color:#fff; padding:10px 18px; border-radius:10px; font-size:0.84rem; font-weight:600; box-shadow:0 10px 30px rgba(0,0,0,0.35); z-index:9999; display:flex; align-items:center; gap:12px; max-width:92%;';
    banner.innerHTML = `
      <span>⚠️ কিছু প্ৰয়োজনীয় লাইব্ৰেৰী (${missing.join(', ')}) লোড হোৱা নাই। অফলাইন সূত্ৰ ব্যৱহাৰ কৰিব পাৰিব।</span>
      <button onclick="this.parentElement.remove()" style="background:rgba(255,255,255,0.25); border:none; color:#fff; border-radius:6px; padding:4px 10px; cursor:pointer; font-weight:bold; font-size:0.8rem;">ঠিক আছে</button>
    `;
    document.body.appendChild(banner);
  }
}

// Initial Greeting & State Sync
window.addEventListener('DOMContentLoaded', () => {
  initExamCountdowns();
  initMoreToolsMenu();
  initMultiQuestionDetector();
  initKeyboardA11y();
  initCdnHealthCheck();

  // Sync Daily Streak & Notebook Badge
  renderStreakUI(getDailyStreak().count);
  updateNotebookBadge(getNotebookEntries().length);

  appendBotMessage(
    "নমস্কাৰ! মই **Axomগণিত Pro** — অসমৰ ছাত্ৰ-ছাত্ৰী আৰু চাকৰি প্ৰাৰ্থীৰ বাবে বিশেষভাৱে নিৰ্মিত গণিত সমাধান মঞ্চ।\n\n" +
    "🔹 **📷 Photo OCR**: কিতাপ বা প্ৰশ্নকাকতৰ ফটো তুলি পঠিয়ালে তৎক্ষণাৎ সমাধান পাব।\n" +
    "🔹 **🎓 বিদ্যালয় মোড**: SEBA/AHSEC-ৰ বাবে বিশদ ধাপ-ধাপে সমাধান।\n" +
    "🔹 **⚡ চাকৰি পৰীক্ষা মোড**: ADRE, APSC-ৰ বাবে ৩০ ছেকেণ্ডৰ চৰ্টকাট ট্ৰিক।\n" +
    "🔹 **📚 সংৰক্ষিত বহী**: সমাধান সংৰক্ষণ কৰি পৰীক্ষাৰ আগত একেলগে PDF ডাউনলোড কৰক।\n\n" +
    "তলৰ উদাহৰণবোৰত ক্লিক কৰক বা কেমেৰা বুটামেৰে প্ৰশ্নৰ ছবি আপলোড কৰক!"
  );
  chatInput.focus();
});