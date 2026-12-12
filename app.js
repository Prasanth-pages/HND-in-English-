import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, query, orderBy, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-analytics.js";

// ==========================================
// 1. FIREBASE CONFIG (hnd-in-english-ati)
// ==========================================
const firebaseConfig = {
  apiKey: "AIzaSyAAiEmVqxL0VZdeJF_z1BBFnIbmU_mbTAs",
  authDomain: "hnd-in-english-ati.firebaseapp.com",
  projectId: "hnd-in-english-ati",
  storageBucket: "hnd-in-english-ati.firebasestorage.app",
  messagingSenderId: "660621656198",
  appId: "1:660621656198:web:2ca86e8ff7b4ee04da5107",
  measurementId: "G-307M46XLW6"
};

// Change this to your secret Admin Passcode
const ADMIN_PASSCODE = "ATI2026";

const isConfigured = Boolean(firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("YOUR_"));
let db = null;

if (isConfigured) {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);

  isSupported().then((supported) => {
    if (supported) {
      getAnalytics(app);
    }
  }).catch(() => {});
} else {
  document.getElementById('setupBanner').classList.remove('hidden');
}

const NOTES_CACHE_KEY = 'cached_notes_list';
const NOTICE_CACHE_KEY = 'cached_assignment_notice';
const OFFLINE_IDS_KEY = 'saved_offline_note_ids';
const ADMIN_AUTH_KEY = 'is_ati_admin_logged_in';

let allNotes = JSON.parse(localStorage.getItem(NOTES_CACHE_KEY) || '[]');
let savedOfflineIds = JSON.parse(localStorage.getItem(OFFLINE_IDS_KEY) || '[]');
let isAdmin = sessionStorage.getItem(ADMIN_AUTH_KEY) === 'true';
let currentFilter = 'All';
let showOfflineOnly = false;

// ==========================================
// 2. ADMIN LOGIN / LOGOUT CONTROLS
// ==========================================
function syncAdminUI() {
  const uploadBtn = document.getElementById('adminUploadBtn');
  const editNoticeBtn = document.getElementById('editNoticeBtn');
  const authBtn = document.getElementById('adminAuthBtn');

  if (isAdmin) {
    uploadBtn.classList.remove('hidden');
    editNoticeBtn.classList.remove('hidden');
    authBtn.textContent = 'Admin Logout';
    authBtn.className = 'text-xs bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 font-semibold px-3 py-1.5 rounded-lg transition';
  } else {
    uploadBtn.classList.add('hidden');
    editNoticeBtn.classList.add('hidden');
    authBtn.textContent = 'Admin Login';
    authBtn.className = 'text-xs bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/30 font-semibold px-3 py-1.5 rounded-lg transition';
  }
}

window.handleAdminAuthClick = function() {
  if (isAdmin) {
    isAdmin = false;
    sessionStorage.removeItem(ADMIN_AUTH_KEY);
    syncAdminUI();
    return;
  }
  const modal = document.getElementById('loginModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.getElementById('loginPassInput').focus();
};

window.closeLoginModal = function() {
  const modal = document.getElementById('loginModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.getElementById('loginForm').reset();
};

document.getElementById('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const entered = document.getElementById('loginPassInput').value;
  if (entered !== ADMIN_PASSCODE) {
    alert("Wrong Admin Passcode!");
    return;
  }
  isAdmin = true;
  sessionStorage.setItem(ADMIN_AUTH_KEY, 'true');
  syncAdminUI();
  closeLoginModal();
});

// ==========================================
// 3. HERO ASSIGNMENT NOTICE LOGIC
// ==========================================
function renderCountdown(deadlineIso) {
  const badge = document.getElementById('noticeCountdown');
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  if (isNaN(diffMs)) {
    badge.textContent = 'Check Deadline';
    return;
  }
  if (diffMs <= 0) {
    badge.textContent = 'Deadline Passed';
    badge.className = 'text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-700 text-slate-300';
    return;
  }
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  badge.textContent = days > 0 ? `${days}d ${hours}h left` : `${hours}h left`;
  badge.className = 'text-xs font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300';
}

function applyNoticeToUI(notice) {
  if (!notice) return;
  document.getElementById('noticeSubjectBadge').textContent = notice.subject;
  document.getElementById('noticeTitle').textContent = notice.title;
  document.getElementById('noticeDetails').textContent = notice.details;
  document.getElementById('noticeDeadlineText').textContent = new Date(notice.deadline).toLocaleString();
  renderCountdown(notice.deadline);
}

async function loadAssignmentNotice() {
  const cached = JSON.parse(localStorage.getItem(NOTICE_CACHE_KEY) || 'null');
  if (cached) applyNoticeToUI(cached);

  if (navigator.onLine && isConfigured) {
    try {
      const snap = await getDoc(doc(db, "notices", "active_assignment"));
      if (snap.exists()) {
        const data = snap.data();
        localStorage.setItem(NOTICE_CACHE_KEY, JSON.stringify(data));
        applyNoticeToUI(data);
      }
    } catch (err) {
      console.log("Using offline cached assignment notice");
    }
  }
}

window.openNoticeModal = function() {
  if (!isAdmin) return;
  const current = JSON.parse(localStorage.getItem(NOTICE_CACHE_KEY) || 'null');
  if (current) {
    document.getElementById('noticeSubject').value = current.subject;
    document.getElementById('noticeTitleInput').value = current.title;
    document.getElementById('noticeDeadlineInput').value = current.deadline.slice(0, 16);
    document.getElementById('noticeDetailsInput').value = current.details;
  }
  const modal = document.getElementById('noticeModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
};

window.closeNoticeModal = function() {
  const modal = document.getElementById('noticeModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
};

document.getElementById('noticeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isAdmin) {
    alert("Admin login required!");
    return;
  }
  const btn = document.getElementById('saveNoticeBtn');
  btn.textContent = "Saving...";
  btn.disabled = true;

  try {
    const noticeData = {
      subject: document.getElementById('noticeSubject').value,
      title: document.getElementById('noticeTitleInput').value,
      deadline: new Date(document.getElementById('noticeDeadlineInput').value).toISOString(),
      details: document.getElementById('noticeDetailsInput').value
    };

    if (isConfigured && navigator.onLine) {
      await setDoc(doc(db, "notices", "active_assignment"), noticeData);
    }
    localStorage.setItem(NOTICE_CACHE_KEY, JSON.stringify(noticeData));
    applyNoticeToUI(noticeData);
    closeNoticeModal();
    document.getElementById('noticeForm').reset();
  } catch (err) {
    alert("Error saving notice: " + err.message);
  } finally {
    btn.textContent = "Save Notice & Sync";
    btn.disabled = false;
  }
});

// ==========================================
// 4. SUBJECT EXPLORER & FIRESTORE NOTES
// ==========================================
function updateSubjectExplorerUI() {
  document.querySelectorAll('[data-count-for]').forEach(badge => {
    const subj = badge.getAttribute('data-count-for');
    const count = allNotes.filter(n => n.subject === subj).length;
    badge.textContent = count;
  });

  document.querySelectorAll('.subject-card').forEach(card => {
    const isSelected = currentFilter === card.getAttribute('data-subject');
    card.classList.toggle('subject-card-active', isSelected);
  });
}

async function loadNotes() {
  if (navigator.onLine && isConfigured) {
    try {
      const q = query(collection(db, "notes"), orderBy("createdAt", "desc"));
      const snapshot = await getDocs(q);
      const cloudNotes = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      allNotes = cloudNotes;
      localStorage.setItem(NOTES_CACHE_KEY, JSON.stringify(allNotes));
    } catch (e) {
      console.log("Using offline cached notes list");
    }
  }
  renderNotes();
}

window.toggleOfflineOnly = function() {
  showOfflineOnly = !showOfflineOnly;
  const btn = document.getElementById('offlineOnlyBtn');
  btn.textContent = showOfflineOnly ? 'Saved Offline Only: ON' : 'Saved Offline Only: OFF';
  btn.classList.toggle('bg-emerald-500/20', showOfflineOnly);
  renderNotes();
};

window.openNoteReader = function(noteId) {
  const note = allNotes.find(n => n.id === noteId);
  if (!note) return;
  document.getElementById('readerSubject').textContent = note.subject;
  document.getElementById('readerTitle').textContent = note.title;
  document.getElementById('readerBody').textContent = note.summary || "No text summary provided.";
  const modal = document.getElementById('noteReaderModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
};

window.closeNoteReader = function() {
  const modal = document.getElementById('noteReaderModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
};

window.renderNotes = function() {
  updateSubjectExplorerUI();

  const container = document.getElementById('notesList');
  const searchTerm = document.getElementById('searchInput').value.toLowerCase();

  const filtered = allNotes.filter(n => {
    const matchSub = currentFilter === 'All' || n.subject === currentFilter;
    const matchText =
      (n.title || '').toLowerCase().includes(searchTerm) ||
      (n.subject || '').toLowerCase().includes(searchTerm) ||
      (n.summary || '').toLowerCase().includes(searchTerm);
    const matchOffline = !showOfflineOnly || savedOfflineIds.includes(n.id);
    return matchSub && matchText && matchOffline;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="glass rounded-2xl p-8 col-span-full text-center">
      <p class="text-slate-300 font-semibold text-sm mb-1">No lecture notes found</p>
      <p class="text-slate-400 text-xs">Lecture notes uploaded by Admin will appear here for the batch.</p>
    </div>`;
    return;
  }

  container.innerHTML = filtered.map(note => {
    const isSaved = savedOfflineIds.includes(note.id);
    const hasFileOrLink = Boolean(note.fileUrl);
    const hasSummary = Boolean(note.summary && note.summary.trim().length > 0);

    let primaryActionHtml = '';
    if (hasFileOrLink) {
      primaryActionHtml = `<a href="${note.fileUrl}" target="_blank" rel="noopener" class="flex-1 text-center bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold py-2 rounded-lg transition">
        Open / View
      </a>`;
    } else if (hasSummary) {
      primaryActionHtml = `<button onclick="openNoteReader('${note.id}')" class="flex-1 text-center bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold py-2 rounded-lg transition">
        Read Notes
      </button>`;
    } else {
      primaryActionHtml = `<span class="flex-1 text-center bg-slate-800 text-slate-400 text-xs font-semibold py-2 rounded-lg">
        Notice Only
      </span>`;
    }

    return `
      <div class="glass rounded-xl p-4 flex flex-col justify-between hover:border-amber-400/40 transition">
        <div>
          <div class="flex justify-between items-start gap-2 mb-2">
            <span class="text-xs font-semibold px-2.5 py-0.5 rounded bg-amber-500/20 text-amber-300">${note.subject}</span>
            <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">${note.fileType || 'NOTE'}</span>
          </div>
          <h3 class="font-bold text-base text-white mb-1 leading-snug">${note.title}</h3>
          ${hasSummary ? `<p class="text-xs text-slate-300 line-clamp-2 mb-2">${note.summary}</p>` : ''}
          <p class="text-xs text-slate-400 mb-4">Uploaded: ${new Date(note.createdAt).toLocaleDateString()}</p>
        </div>
        <div class="flex gap-2">
          ${primaryActionHtml}
          <button onclick="saveForOffline('${note.id}', this)" class="${isSaved ? 'bg-emerald-500/25 text-amber-300 border-amber-400/40' : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border-emerald-500/30'} border text-xs font-semibold px-3 py-2 rounded-lg transition">
            ${isSaved ? '✓ Saved' : 'Save Offline'}
          </button>
        </div>
      </div>
    `;
  }).join('');
};

window.saveForOffline = async function(noteId, btn) {
  const note = allNotes.find(n => n.id === noteId);
  if (!note) return;

  btn.textContent = "Saving...";
  try {
    if (note.fileUrl && note.fileUrl.startsWith('http') && 'caches' in window) {
      const cache = await caches.open('hnde-notes-v1');
      await cache.add(note.fileUrl).catch(() => {});
    }
    if (!savedOfflineIds.includes(noteId)) {
      savedOfflineIds.push(noteId);
      localStorage.setItem(OFFLINE_IDS_KEY, JSON.stringify(savedOfflineIds));
    }
    localStorage.setItem(NOTES_CACHE_KEY, JSON.stringify(allNotes));
    btn.textContent = "✓ Saved";
    btn.classList.remove('text-emerald-400');
    btn.classList.add('text-amber-300');
  } catch (err) {
    btn.textContent = "✓ Saved";
  }
};

window.filterNotes = function(subject) {
  currentFilter = subject;
  updateSubjectExplorerUI();
  renderNotes();
};

window.toggleAdminModal = () => {
  if (!isAdmin) return;
  const modal = document.getElementById('adminModal');
  modal.classList.toggle('hidden');
  modal.classList.toggle('flex');
};

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

document.getElementById('uploadForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isAdmin) {
    alert("Only Admin can upload notes!");
    return;
  }

  const btn = document.getElementById('uploadBtn');
  btn.textContent = "Saving...";
  btn.disabled = true;

  try {
    const subject = document.getElementById('noteSubject').value;
    const title = document.getElementById('noteTitle').value.trim();
    const file = document.getElementById('noteFile').files[0];
    const linkInput = document.getElementById('noteLink').value.trim();
    const summary = document.getElementById('noteSummary').value.trim();

    let fileUrl = linkInput || '';
    let fileType = linkInput ? 'LINK' : (summary ? 'TEXT' : 'NOTE');

    if (file) {
      // Firestore document size limit is 1 MB; keep direct file ~700 KB safe
      if (file.size > 700 * 1024) {
        throw new Error("File is larger than 700 KB. Please paste a Google Drive / file link above instead.");
      }
      fileUrl = await readFileAsDataUrl(file);
      fileType = (file.name.split('.').pop() || 'FILE').toUpperCase();
    }

    const newNote = {
      id: 'local_' + Date.now(),
      subject,
      title,
      fileUrl,
      fileType,
      summary,
      createdAt: Date.now()
    };

    if (isConfigured && navigator.onLine) {
      const { id, ...cloudPayload } = newNote;
      const docRef = await addDoc(collection(db, "notes"), cloudPayload);
      newNote.id = docRef.id;
    }

    allNotes.unshift(newNote);
    localStorage.setItem(NOTES_CACHE_KEY, JSON.stringify(allNotes));
    renderNotes();

    alert("Note saved and synced!");
    document.getElementById('uploadForm').reset();
    toggleAdminModal();
  } catch (error) {
    alert("Save failed: " + error.message);
  } finally {
    btn.textContent = "Save & Sync to Batch";
    btn.disabled = false;
  }
});

syncAdminUI();
loadAssignmentNotice();
loadNotes();
