// app.js - Lógica principal do Meu Treino (Calistenia e Academia)
const firebaseConfig = {
  apiKey: "AIzaSyD8vpjiC1Xfh07Ks9Vjbf-juLQTOdfyzKM",
  authDomain: "calistenia-emerson-joselene.firebaseapp.com",
  projectId: "calistenia-emerson-joselene",
  storageBucket: "calistenia-emerson-joselene.firebasestorage.app",
  messagingSenderId: "18091356237",
  appId: "1:18091356237:web:e5a9b0a6b44bc76ab2ac04",
  measurementId: "G-DR2RPKYV9L"
};

// Mapeamento de UIDs do Firebase Auth para documentos legados de calistenia (sem e-mails no código)
const LEGACY_DOCS = {
  "5zzzIcMWdAamPhvT1wIZ8wx8EEA2": "emerson",
  "3YWqTdOR7qRpFF9LDYWsfd4om723": "joselene"
};

const REPO_URL = "https://github.com/eperondi/treino-calistenia";
const Rec = window.TreinoRecommendation;

let auth = null;
let db = null;
let currentUser = null;
let stopProgressWatch = null;
let stopProfileWatch = null;
let authMode = "login";
let currentRoute = "treino";
let tutorialModality = "academia";
let tutorialSearch = "";
let tutorialGroup = "todos";

let state = {
  profile: null,
  modality: "calistenia",
  levels: { calistenia: 0, academia: 0 },
  weeks: { calistenia: 0, academia: 0 },
  progress: { schemaVersion: 2, sets: {}, loads: {}, lastLoads: {}, updatedAt: 0 },
  legacyChecked: false
};

// ============================================================================
// Inicialização
// ============================================================================
document.addEventListener("DOMContentLoaded", () => {
  renderVersionFooter();
  setupAuthUI();
  setupGlobalListeners();
  setupWakeLock();
  initFirebase();
});

function renderVersionFooter() {
  const ver = typeof APP_VERSION !== "undefined" ? APP_VERSION : { commit: "dev", date: "" };
  const isDev = !ver.commit || ver.commit === "dev" || ver.commit.includes("__APP_VERSION__");
  const html = isDev
    ? "versão dev"
    : `versão <a href="${REPO_URL}/commit/${encodeURIComponent(ver.commit)}" target="_blank" rel="noopener">${escapeHtml(ver.commit)}</a>${ver.date ? " · " + escapeHtml(ver.date) : ""}`;

  const footerEl = document.getElementById("app-version");
  const authEl = document.getElementById("auth-version");
  if (footerEl) footerEl.innerHTML = html;
  if (authEl) authEl.innerHTML = html;
}

function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ============================================================================
// Screen Wake Lock
// ============================================================================
let wakeLock = null;
let wakeLockPending = false;

async function requestWakeLock() {
  if (!("wakeLock" in navigator) || wakeLock || wakeLockPending) return;
  if (document.visibilityState !== "visible") return;
  wakeLockPending = true;
  try {
    const lock = await navigator.wakeLock.request("screen");
    wakeLock = lock;
    lock.addEventListener("release", () => {
      if (wakeLock === lock) wakeLock = null;
    });
  } catch (err) {
    wakeLock = null;
  } finally {
    wakeLockPending = false;
  }
}

function setupWakeLock() {
  if (!("wakeLock" in navigator)) return;
  requestWakeLock();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") requestWakeLock();
  });
  const retryOnGesture = () => {
    if (!wakeLock) requestWakeLock();
  };
  document.addEventListener("pointerdown", retryOnGesture, { once: true, passive: true });
  document.addEventListener("click", retryOnGesture, { once: true });
}

// ============================================================================
// Firebase Auth & Bootstrap
// ============================================================================
function initFirebase() {
  if (typeof firebase === "undefined") {
    showAuthScreen();
    showAuthOfflineIfNeeded();
    setAuthMessage("Não foi possível carregar o módulo de autenticação. Verifique sua conexão.", "danger");
    return;
  }
  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }
  auth = firebase.auth();
  auth.languageCode = "pt";
  if (firebase.auth && firebase.auth.Auth && firebase.auth.Auth.Persistence) {
    auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
  }
  db = firebase.firestore();

  auth.onAuthStateChanged((user) => {
    onAuthChanged(user);
  });
}

function showBootScreen(show) {
  document.getElementById("boot-screen").classList.toggle("hidden", !show);
}

function showAuthScreen() {
  showBootScreen(false);
  document.getElementById("app-shell").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  showAuthOfflineIfNeeded();
}

function showAppShell() {
  showBootScreen(false);
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");
}

function showAuthOfflineIfNeeded() {
  const banner = document.getElementById("auth-offline-banner");
  if (!banner) return;
  banner.classList.toggle("hidden", navigator.onLine);
}

function setAuthMessage(text, type) {
  const box = document.getElementById("auth-message");
  if (!box) return;
  if (!text) {
    box.className = "alert-box hidden";
    box.textContent = "";
    return;
  }
  box.className = "alert-box alert-" + (type || "info");
  box.textContent = text;
}

function translateAuthError(err) {
  const code = (err && err.code) || "";
  switch (code) {
    case "auth/invalid-email":
      return "Informe um endereço de e-mail válido.";
    case "auth/user-disabled":
      return "Esta conta foi desativada.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "E-mail ou senha incorretos.";
    case "auth/email-already-in-use":
      return "Já existe uma conta cadastrada com este e-mail. Tente Entrar ou Esqueci a senha.";
    case "auth/weak-password":
      return "A senha precisa ter pelo menos 6 caracteres.";
    case "auth/too-many-requests":
      return "Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.";
    case "auth/network-request-failed":
      return "Sem conexão com a internet. Tente novamente quando estiver online.";
    default:
      return (err && err.message) || "Ocorreu um erro ao autenticar. Tente novamente.";
  }
}

function setupAuthUI() {
  document.querySelectorAll(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      authMode = tab.dataset.authMode;
      document.querySelectorAll(".auth-tab").forEach((t) => {
        const active = t.dataset.authMode === authMode;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      });
      const passField = document.getElementById("auth-password-field");
      const confirmField = document.getElementById("auth-password-confirm-field");
      const submitBtn = document.getElementById("auth-submit");
      const passInput = document.getElementById("auth-password");

      setAuthMessage("");
      if (authMode === "login") {
        passField.classList.remove("hidden");
        confirmField.classList.add("hidden");
        passInput.autocomplete = "current-password";
        submitBtn.textContent = "Entrar";
      } else if (authMode === "signup") {
        passField.classList.remove("hidden");
        confirmField.classList.remove("hidden");
        passInput.autocomplete = "new-password";
        submitBtn.textContent = "Criar conta";
      } else {
        passField.classList.add("hidden");
        confirmField.classList.add("hidden");
        submitBtn.textContent = "Enviar link de redefinição";
      }
    });
  });

  document.getElementById("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!auth) return;
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;
    const confirm = document.getElementById("auth-password-confirm").value;
    const submitBtn = document.getElementById("auth-submit");

    if (!email) {
      setAuthMessage("Informe seu e-mail.", "warning");
      return;
    }

    if (authMode !== "reset" && password.length < 6) {
      setAuthMessage("A senha precisa ter pelo menos 6 caracteres.", "warning");
      return;
    }

    if (authMode === "signup" && password !== confirm) {
      setAuthMessage("As senhas não coincidem.", "warning");
      return;
    }

    submitBtn.disabled = true;
    setAuthMessage("");

    try {
      if (authMode === "login") {
        await auth.signInWithEmailAndPassword(email, password);
      } else if (authMode === "signup") {
        await auth.createUserWithEmailAndPassword(email, password);
      } else {
        await auth.sendPasswordResetEmail(email);
        setAuthMessage("Link de redefinição enviado! Verifique sua caixa de entrada e o spam.", "success");
      }
    } catch (err) {
      setAuthMessage(translateAuthError(err), "danger");
    } finally {
      submitBtn.disabled = false;
    }
  });

  window.addEventListener("online", showAuthOfflineIfNeeded);
  window.addEventListener("offline", showAuthOfflineIfNeeded);
}

async function onAuthChanged(user) {
  cleanupWatchers();
  stopTimer();

  if (!user) {
    currentUser = null;
    state.profile = null;
    state.progress = { schemaVersion: 2, sets: {}, loads: {}, lastLoads: {}, updatedAt: 0 };
    state.legacyChecked = false;
    showAuthScreen();
    return;
  }

  currentUser = user;
  state.legacyChecked = false;
  loadLocalUserState(user.uid);
  showAppShell();
  updateUserGreeting();
  checkLegacyLocalBanner();
  watchUserProfile(user.uid);
  watchUserProgress(user.uid);

  // Se o perfil ainda não existe, encaminha para o onboarding
  if (!isProfileComplete(state.profile)) {
    navigateTo("perfil");
  } else {
    handleHashRoute();
  }
}

function cleanupWatchers() {
  if (stopProgressWatch) {
    stopProgressWatch();
    stopProgressWatch = null;
  }
  if (stopProfileWatch) {
    stopProfileWatch();
    stopProfileWatch = null;
  }
}

// ============================================================================
// Estado local e sincronização com Firestore (users/{uid} e progress/{uid})
// ============================================================================
function storageKey(prefix, uid) {
  return prefix + "_" + (uid || (currentUser && currentUser.uid) || "anon");
}

function loadLocalUserState(uid) {
  try {
    const rawProfile = localStorage.getItem(storageKey("profile", uid));
    state.profile = rawProfile ? JSON.parse(rawProfile) : null;
  } catch (e) {
    state.profile = null;
  }

  try {
    const rawPrefs = localStorage.getItem(storageKey("prefs", uid));
    const prefs = rawPrefs ? JSON.parse(rawPrefs) : null;
    applyPrefs(prefs || (state.profile && state.profile.prefs));
  } catch (e) {
    applyPrefs(null);
  }

  try {
    const rawProg = localStorage.getItem(storageKey("progress_v2", uid));
    if (rawProg) {
      const parsed = JSON.parse(rawProg);
      const mig = Rec.migrateProgressKeys(parsed.sets || {});
      state.progress = {
        schemaVersion: 2,
        sets: mig.sets,
        loads: parsed.loads || {},
        lastLoads: parsed.lastLoads || {},
        updatedAt: Number(parsed.updatedAt || 0)
      };
    } else {
      state.progress = { schemaVersion: 2, sets: {}, loads: {}, lastLoads: {}, updatedAt: 0 };
    }
  } catch (e) {
    state.progress = { schemaVersion: 2, sets: {}, loads: {}, lastLoads: {}, updatedAt: 0 };
  }
}

function applyPrefs(prefs) {
  state.modality = prefs && prefs.modality === "academia" ? "academia" : "calistenia";
  state.levels = {
    calistenia: clampLevel(prefs && prefs.levels && prefs.levels.calistenia),
    academia: clampLevel(prefs && prefs.levels && prefs.levels.academia)
  };
  state.weeks = {
    calistenia: clampWeek(prefs && prefs.weeks && prefs.weeks.calistenia),
    academia: clampWeek(prefs && prefs.weeks && prefs.weeks.academia)
  };
}

function clampLevel(n) {
  const v = Number(n);
  return Number.isInteger(v) && v >= 0 && v < 5 ? v : 0;
}

function clampWeek(n) {
  const v = Number(n);
  return Number.isInteger(v) && v >= 0 && v < 4 ? v : 0;
}

function saveLocalProgress() {
  if (!currentUser) return;
  localStorage.setItem(storageKey("progress_v2", currentUser.uid), JSON.stringify(state.progress));
}

function savePrefs() {
  if (!currentUser) return;
  const prefs = {
    modality: state.modality,
    levels: { ...state.levels },
    weeks: { ...state.weeks }
  };
  localStorage.setItem(storageKey("prefs", currentUser.uid), JSON.stringify(prefs));
  if (state.profile) {
    state.profile.prefs = prefs;
    localStorage.setItem(storageKey("profile", currentUser.uid), JSON.stringify(state.profile));
  }
  if (db) {
    db.collection("users").doc(currentUser.uid).set(
      { prefs, updatedAt: Date.now() },
      { merge: true }
    ).catch(() => {});
  }
}

function setSyncStatus(text, tone) {
  const el = document.getElementById("sync-status");
  if (!el) return;
  el.textContent = text;
  el.className = "sync-badge" + (tone ? " " + tone : "");
}

function isProfileComplete(profile) {
  return Boolean(profile && profile.nome && profile.sexo && profile.dataNascimento);
}

function updateUserGreeting() {
  const el = document.getElementById("user-greeting");
  if (!el) return;
  const firstName = (state.profile && state.profile.nome)
    ? state.profile.nome.trim().split(/\s+/)[0]
    : "";
  el.textContent = firstName || "Minha conta";
}

function watchUserProfile(uid) {
  if (!db) return;
  stopProfileWatch = db.collection("users").doc(uid).onSnapshot((snap) => {
    if (!currentUser || currentUser.uid !== uid) return;
    if (snap.exists) {
      const data = snap.data() || {};
      const wasIncomplete = !isProfileComplete(state.profile);
      state.profile = { ...(state.profile || {}), ...data };
      localStorage.setItem(storageKey("profile", uid), JSON.stringify(state.profile));
      if (data.prefs) applyPrefs(data.prefs);
      updateUserGreeting();
      if (wasIncomplete && isProfileComplete(state.profile) && currentRoute === "perfil") {
        navigateTo("treino");
      } else {
        renderActiveView();
      }
    }
  }, () => {});
}

function hasAnyMarks(prog) {
  if (!prog) return false;
  const sets = prog.sets || {};
  return Object.values(sets).some((v) => Number(v) > 0);
}

function watchUserProgress(uid) {
  if (!db) {
    setSyncStatus("Modo local", "warn");
    return;
  }
  stopProgressWatch = db.collection("progress").doc(uid).onSnapshot(async (snap) => {
    if (!currentUser || currentUser.uid !== uid) return;

    if (!snap.exists) {
      // Primeira vez com progress/{uid} vazio: tenta migrar documento legado mapeado
      if (!state.legacyChecked) {
        state.legacyChecked = true;
        await tryImportLegacyFirestoreDoc(uid);
      }
      if (hasAnyMarks(state.progress)) {
        await pushFullProgressMerge(uid);
      }
      setSyncStatus("Sincronizado", "ok");
      renderActiveView();
      return;
    }

    const remote = snap.data() || {};
    const mig = Rec.migrateProgressKeys(remote.sets || {});

    // Mescla por chave (sem sobrescrever chaves locais mais recentes ou de outra modalidade)
    const mergedSets = { ...(state.progress.sets || {}), ...mig.sets };
    const mergedLoads = deepMergeLoads(state.progress.loads || {}, remote.loads || {});
    const mergedLastLoads = mergeLastLoads(state.progress.lastLoads || {}, remote.lastLoads || {});

    state.progress = {
      schemaVersion: 2,
      sets: mergedSets,
      loads: mergedLoads,
      lastLoads: mergedLastLoads,
      updatedAt: Math.max(Number(state.progress.updatedAt || 0), Number(remote.updatedAt || 0))
    };
    saveLocalProgress();

    // Se encontrou chaves antigas sem prefixo no documento remoto, grava a versão migrada com merge
    if (mig.migrated || Number(remote.schemaVersion || 0) < 2) {
      db.collection("progress").doc(uid).set(
        { schemaVersion: 2, sets: mig.sets, updatedAt: Date.now() },
        { merge: true }
      ).catch(() => {});
    }

    // Se o doc existe mas está sem marcações, ainda checa o legado uma vez
    if (!hasAnyMarks(state.progress) && !state.legacyChecked) {
      state.legacyChecked = true;
      await tryImportLegacyFirestoreDoc(uid);
    }

    setSyncStatus("Sincronizado", "ok");
    if (currentRoute === "treino") {
      renderCurrentWeek();
      updateOverallProgress();
    }
  }, () => {
    setSyncStatus("Offline", "warn");
  });
}

function deepMergeLoads(localLoads, remoteLoads) {
  const out = { ...localLoads };
  Object.keys(remoteLoads || {}).forEach((exKey) => {
    const rMap = remoteLoads[exKey] || {};
    const lMap = out[exKey] || {};
    const mergedEx = { ...lMap };
    Object.keys(rMap).forEach((idx) => {
      const rItem = rMap[idx];
      const lItem = mergedEx[idx];
      if (!lItem || Number(rItem && rItem.at || 0) >= Number(lItem.at || 0)) {
        mergedEx[idx] = rItem;
      }
    });
    out[exKey] = mergedEx;
  });
  return out;
}

function mergeLastLoads(localLast, remoteLast) {
  const out = { ...localLast };
  Object.keys(remoteLast || {}).forEach((slug) => {
    const r = remoteLast[slug];
    const l = out[slug];
    if (!l || Number(r && r.at || 0) >= Number(l.at || 0)) {
      out[slug] = r;
    }
  });
  return out;
}

async function tryImportLegacyFirestoreDoc(uid) {
  const legacyId = LEGACY_DOCS[uid];
  if (!legacyId || !db) return;
  try {
    const legacySnap = await db.collection("progress").doc(legacyId).get();
    if (!legacySnap.exists) return;
    const legacyData = legacySnap.data() || {};
    const mig = Rec.migrateProgressKeys(legacyData.sets || {});
    if (!Object.keys(mig.sets).length) return;

    state.progress.sets = { ...mig.sets, ...(state.progress.sets || {}) };
    state.progress.updatedAt = Date.now();
    saveLocalProgress();

    await db.collection("progress").doc(uid).set(
      {
        schemaVersion: 2,
        sets: state.progress.sets,
        migratedFrom: legacyId,
        updatedAt: state.progress.updatedAt
      },
      { merge: true }
    );
  } catch (e) {
    // Sem permissão ou offline — segue normalmente
  }
}

async function pushFullProgressMerge(uid) {
  if (!db) return;
  try {
    await db.collection("progress").doc(uid).set(
      {
        schemaVersion: 2,
        sets: state.progress.sets || {},
        loads: state.progress.loads || {},
        lastLoads: state.progress.lastLoads || {},
        updatedAt: state.progress.updatedAt || Date.now()
      },
      { merge: true }
    );
    setSyncStatus("Sincronizado", "ok");
  } catch (e) {
    setSyncStatus("Salvo só neste aparelho", "warn");
  }
}

function writeProgressPatch(patch) {
  const now = Date.now();
  state.progress.updatedAt = now;
  saveLocalProgress();
  if (!db || !currentUser) return;
  const payload = { schemaVersion: 2, updatedAt: now, ...patch };
  db.collection("progress").doc(currentUser.uid)
    .set(payload, { merge: true })
    .then(() => setSyncStatus("Sincronizado", "ok"))
    .catch(() => setSyncStatus("Salvo só neste aparelho", "warn"));
}

// ============================================================================
// Importação de progresso legado do localStorage (progress_emerson / progress_esposa)
// ============================================================================
function findLegacyLocalData() {
  const found = [];
  ["emerson", "esposa"].forEach((key) => {
    try {
      const raw = localStorage.getItem("progress_" + key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const count = Object.values(parsed || {}).filter((v) => Number(v) > 0).length;
      if (count > 0) {
        found.push({ key, label: key === "emerson" ? "Emerson" : "Joselene", sets: parsed, count });
      }
    } catch (e) {}
  });
  return found;
}

function checkLegacyLocalBanner() {
  const banner = document.getElementById("legacy-local-banner");
  const textEl = document.getElementById("legacy-local-text");
  if (!banner || !currentUser) return;
  if (localStorage.getItem(storageKey("legacy_local_handled", currentUser.uid))) {
    banner.classList.add("hidden");
    return;
  }
  const found = findLegacyLocalData();
  if (!found.length) {
    banner.classList.add("hidden");
    return;
  }
  const summary = found.map((f) => `${f.label} (${f.count} exercícios)`).join(" e ");
  textEl.textContent = `Encontramos marcações antigas de Calistenia salvas neste aparelho: ${summary}. Deseja importar para sua conta?`;
  banner.classList.remove("hidden");
}

function importLegacyLocalData() {
  if (!currentUser) return;
  const found = findLegacyLocalData();
  if (!found.length) return;
  const merged = {};
  found.forEach((item) => {
    const mig = Rec.migrateProgressKeys(item.sets);
    Object.keys(mig.sets).forEach((k) => {
      merged[k] = Math.max(merged[k] || 0, mig.sets[k]);
    });
  });
  state.progress.sets = { ...merged, ...(state.progress.sets || {}) };
  writeProgressPatch({ sets: state.progress.sets });
  localStorage.setItem(storageKey("legacy_local_handled", currentUser.uid), "imported");
  document.getElementById("legacy-local-banner").classList.add("hidden");
  renderActiveView();
}

// ============================================================================
// Navegação e Listeners globais
// ============================================================================
function setupGlobalListeners() {
  window.addEventListener("hashchange", handleHashRoute);

  document.getElementById("btn-logout").addEventListener("click", () => {
    if (auth) auth.signOut();
  });

  document.querySelectorAll(".modality-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mod = btn.dataset.modality;
      if (mod !== "calistenia" && mod !== "academia") return;
      state.modality = mod;
      stopTimer();
      savePrefs();
      syncModalityUI();
      renderTreinoView();
    });
  });

  document.getElementById("btn-reset").addEventListener("click", () => {
    if (!currentUser) return;
    const modLabel = state.modality === "academia" ? "Academia" : "Calistenia";
    if (!confirm(`Zerar todo o progresso de ${modLabel} da sua conta?`)) return;
    const prefix = state.modality + ":";
    const setsPatch = {};
    Object.keys(state.progress.sets || {}).forEach((k) => {
      if (k.startsWith(prefix)) {
        delete state.progress.sets[k];
        setsPatch[k] = firebase && firebase.firestore && firebase.firestore.FieldValue
          ? firebase.firestore.FieldValue.delete()
          : 0;
      }
    });
    const loadsPatch = {};
    if (state.modality === "academia") {
      Object.keys(state.progress.loads || {}).forEach((k) => {
        if (k.startsWith(prefix)) {
          delete state.progress.loads[k];
          loadsPatch[k] = firebase && firebase.firestore && firebase.firestore.FieldValue
            ? firebase.firestore.FieldValue.delete()
            : null;
        }
      });
    }
    const patch = { sets: setsPatch };
    if (Object.keys(loadsPatch).length) patch.loads = loadsPatch;
    writeProgressPatch(patch);
    renderTreinoView();
  });

  document.getElementById("btn-import-local").addEventListener("click", importLegacyLocalData);
  document.getElementById("btn-dismiss-local").addEventListener("click", () => {
    if (currentUser) {
      localStorage.setItem(storageKey("legacy_local_handled", currentUser.uid), "dismissed");
    }
    document.getElementById("legacy-local-banner").classList.add("hidden");
  });

  // Modal de vídeo (botão fechar, clique fora, tecla Esc)
  document.getElementById("modal-close").addEventListener("click", closeVideoModal);
  document.getElementById("video-modal").addEventListener("click", (e) => {
    if (e.target.id === "video-modal") closeVideoModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const modal = document.getElementById("video-modal");
      if (modal && !modal.classList.contains("hidden")) {
        closeVideoModal();
      }
    }
  });
}

function navigateTo(route) {
  const target = "#/" + route;
  if (window.location.hash !== target) {
    window.location.hash = target;
  } else {
    handleHashRoute();
  }
}

function handleHashRoute() {
  if (!currentUser) return;
  const raw = (window.location.hash || "#/treino").replace(/^#\/?/, "");
  const valid = ["treino", "tutoriais", "fontes", "perfil"];
  let route = valid.includes(raw) ? raw : "treino";

  // Exige perfil completo antes de liberar o treino
  if (!isProfileComplete(state.profile) && route === "treino") {
    route = "perfil";
  }

  currentRoute = route;
  document.querySelectorAll(".nav-pill").forEach((a) => {
    a.classList.toggle("active", a.dataset.route === route);
  });

  document.getElementById("treino-header-controls").classList.toggle("hidden", route !== "treino");
  document.getElementById("footer-reset-wrap").classList.toggle("hidden", route !== "treino");

  valid.forEach((r) => {
    document.getElementById("view-" + r).classList.toggle("hidden", r !== route);
  });

  renderActiveView();
}

function renderActiveView() {
  if (currentRoute === "treino") renderTreinoView();
  else if (currentRoute === "tutoriais") renderTutoriaisView();
  else if (currentRoute === "fontes") renderFontesView();
  else if (currentRoute === "perfil") renderPerfilView();
}

// ============================================================================
// Modalidade, Níveis, Semanas e Exercícios
// ============================================================================
function getSexKey() {
  return state.profile && state.profile.sexo === "feminino" ? "feminino" : "masculino";
}

function getActiveLevels() {
  if (state.modality === "academia") {
    const sex = getSexKey();
    return (typeof treinoAcademia !== "undefined" && treinoAcademia[sex] && treinoAcademia[sex].levels) || [];
  }
  return (typeof treinoData !== "undefined" && treinoData.levels) || [];
}

function getCurrentLevelIndex() {
  return clampLevel(state.levels[state.modality]);
}

function getCurrentWeekIndex() {
  return clampWeek(state.weeks[state.modality]);
}

function getActiveWeeks() {
  const levels = getActiveLevels();
  const lvl = levels[getCurrentLevelIndex()];
  return (lvl && lvl.weeks) || [];
}

function makeExerciseKey(dayId, exIndex) {
  if (state.modality === "academia") {
    const sex = getSexKey();
    const lvl = getActiveLevels()[getCurrentLevelIndex()];
    const lvlId = (lvl && lvl.id) || Rec.LEVEL_IDS[getCurrentLevelIndex()] || "basico";
    return `academia:${sex}:${lvlId}:${dayId}_ex${exIndex}`;
  }
  return `calistenia:${dayId}_ex${exIndex}`;
}

function syncModalityUI() {
  document.querySelectorAll(".modality-btn").forEach((btn) => {
    const active = btn.dataset.modality === state.modality;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function renderTreinoView() {
  syncModalityUI();
  renderAcademiaInfoBar();
  renderLevelsNav();
  renderWeeksNav();
  renderCurrentWeek();
  updateOverallProgress();
}

function renderAcademiaInfoBar() {
  const bar = document.getElementById("academia-info-bar");
  if (!bar) return;
  if (state.modality !== "academia") {
    bar.classList.add("hidden");
    return;
  }
  const sex = getSexKey();
  const rec = state.profile ? Rec.recommendLevel(state.profile) : null;
  const splitLabel = sex === "feminino"
    ? "Divisão Feminina (Inf · Sup · Inf · Inf · Func)"
    : "Divisão Masculina (Sup · Inf · Sup · Sup · Func)";
  const recText = rec ? `Nível sugerido: <strong>${escapeHtml(rec.levelTitle)}</strong>` : "";
  bar.innerHTML = `<span>${splitLabel}</span><span>${recText}</span>`;
  bar.classList.remove("hidden");
}

function renderLevelsNav() {
  const nav = document.getElementById("levels-nav");
  if (!nav) return;
  nav.innerHTML = "";
  const levels = getActiveLevels();
  const activeIdx = getCurrentLevelIndex();
  const recIdx = (state.modality === "academia" && state.profile)
    ? Rec.recommendLevel(state.profile).levelIndex
    : -1;

  levels.forEach((level, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "level-btn"
      + (index === activeIdx ? " active" : "")
      + (index === recIdx ? " recommended" : "");
    btn.setAttribute("aria-pressed", String(index === activeIdx));
    btn.textContent = level.title + (index === recIdx ? " ★" : "");
    btn.addEventListener("click", () => {
      state.levels[state.modality] = index;
      state.weeks[state.modality] = 0;
      stopTimer();
      savePrefs();
      renderLevelsNav();
      renderWeeksNav();
      renderCurrentWeek();
      updateOverallProgress();
    });
    nav.appendChild(btn);
  });
}

function renderWeeksNav() {
  const nav = document.getElementById("weeks-nav");
  if (!nav) return;
  nav.innerHTML = "";
  const weeksList = getActiveWeeks();
  const activeW = getCurrentWeekIndex();

  weeksList.forEach((week, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "week-btn" + (index === activeW ? " active" : "");
    btn.setAttribute("aria-pressed", String(index === activeW));
    btn.innerHTML = `${escapeHtml(week.title)}<span class="week-progress">${getWeekProgress(index)}%</span>`;
    btn.addEventListener("click", () => {
      state.weeks[state.modality] = index;
      savePrefs();
      renderWeeksNav();
      renderCurrentWeek();
    });
    nav.appendChild(btn);
  });
}

function getCompletedSets(exKey) {
  return Number((state.progress.sets && state.progress.sets[exKey]) || 0);
}

function getDayProgress(day) {
  let total = 0;
  let done = 0;
  day.exercises.forEach((ex, i) => {
    const s = Number(ex.sets) || 1;
    const key = makeExerciseKey(day.id, i);
    total += s;
    done += Math.min(getCompletedSets(key), s);
  });
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

function getWeekProgress(weekIndex) {
  const week = getActiveWeeks()[weekIndex];
  if (!week) return 0;
  let total = 0;
  let done = 0;
  week.days.forEach((day) => {
    day.exercises.forEach((ex, i) => {
      const s = Number(ex.sets) || 1;
      const key = makeExerciseKey(day.id, i);
      total += s;
      done += Math.min(getCompletedSets(key), s);
    });
  });
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

function updateOverallProgress() {
  let total = 0;
  let done = 0;
  getActiveWeeks().forEach((week) => {
    week.days.forEach((day) => {
      day.exercises.forEach((ex, i) => {
        const s = Number(ex.sets) || 1;
        const key = makeExerciseKey(day.id, i);
        total += s;
        done += Math.min(getCompletedSets(key), s);
      });
    });
  });
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const fill = document.getElementById("overall-progress");
  const txt = document.getElementById("progress-text");
  if (fill) fill.style.width = percent + "%";
  if (txt) txt.textContent = percent + "% concluído";
}

function updateWeekButtons() {
  document.querySelectorAll(".week-btn").forEach((btn, index) => {
    const span = btn.querySelector(".week-progress");
    if (span) span.textContent = getWeekProgress(index) + "%";
  });
}

function renderCurrentWeek() {
  const main = document.getElementById("main-content");
  if (!main) return;
  const week = getActiveWeeks()[getCurrentWeekIndex()];
  if (!week) {
    main.innerHTML = '<div class="welcome"><p>Nenhum treino nesta semana.</p></div>';
    return;
  }

  let html = "";
  week.days.forEach((day) => {
    const dayProgress = getDayProgress(day);
    const durBadge = day.duracaoEstimadaMin
      ? `<span class="day-duration">~${day.duracaoEstimadaMin} min</span>`
      : "";

    html += `
      <section class="day-section">
        <div class="day-header">
          <div class="day-title-wrap">
            <h2 class="day-title">${escapeHtml(day.title)}</h2>
            ${durBadge}
          </div>
          <button type="button" class="day-complete-btn ${dayProgress === 100 ? "done" : ""}"
                  aria-pressed="${dayProgress === 100}"
                  onclick="toggleDay('${escapeHtml(day.id)}')">
            ${dayProgress === 100 ? "✓ Completo" : "Marcar dia"}
          </button>
        </div>
    `;

    day.exercises.forEach((ex, exIndex) => {
      const exKey = makeExerciseKey(day.id, exIndex);
      const totalSets = Number(ex.sets) || 1;
      const completedSets = getCompletedSets(exKey);
      const isCompleted = completedSets >= totalSets;
      const restSeconds = firstSeconds(ex.rest);
      const workSeconds = /segundo/i.test(ex.reps || "") ? firstSeconds(ex.reps) : 0;
      const isGymLoad = state.modality === "academia" && ex.tipo === "exercicio";
      const isWarmup = state.modality === "academia" && ex.tipo === "aquecimento";
      const slug = Rec.slugifyExercise(ex.name);
      const lastLoad = isGymLoad && state.progress.lastLoads ? state.progress.lastLoads[slug] : null;

      const chips = [];
      if (isWarmup) chips.push('<span class="chip chip-warmup">Aquecimento</span>');
      if (ex.grupo) chips.push(`<span class="chip">${escapeHtml(ex.grupo)}</span>`);
      if (ex.equipamento) chips.push(`<span class="chip">${escapeHtml(ex.equipamento)}</span>`);

      html += `
        <div class="exercise-card ${isCompleted ? "completed" : ""} ${isWarmup ? "warmup" : ""}" data-ex-key="${escapeHtml(exKey)}">
          <div class="exercise-header">
            <div class="exercise-name">${escapeHtml(ex.name)}</div>
            ${ex.video ? `<button type="button" class="video-btn" aria-label="Assistir vídeo de ${escapeHtml(ex.name)}" onclick="openVideo('${escapeHtml(ex.video)}')">▶ Vídeo</button>` : ""}
          </div>
          ${chips.length ? `<div class="badge-row">${chips.join("")}</div>` : ""}
          <div class="exercise-meta">
            <span>${totalSets} ${totalSets === 1 ? "série" : "séries"}</span>
            <span>${escapeHtml(ex.reps)}</span>
            <span>Descanso: ${escapeHtml(ex.rest)}</span>
          </div>
      `;

      if (isGymLoad) {
        if (lastLoad && (lastLoad.kg != null || lastLoad.reps != null)) {
          const kgTxt = lastLoad.kg != null ? `${lastLoad.kg} kg` : "sem carga";
          const repsTxt = lastLoad.reps != null ? ` × ${lastLoad.reps}` : "";
          html += `<div class="last-load-badge">Última vez: ${escapeHtml(kgTxt + repsTxt)}</div>`;
        }
        const exLoads = (state.progress.loads && state.progress.loads[exKey]) || {};
        html += '<div class="gym-sets-list">';
        for (let i = 0; i < totalSets; i++) {
          const log = exLoads[String(i)] || {};
          const setDone = typeof log.done === "boolean" ? log.done : (i < completedSets);
          const kgVal = log.kg != null ? log.kg : "";
          const repsVal = log.reps != null ? log.reps : "";
          html += `
            <div class="gym-set-item ${setDone ? "done" : ""}">
              <span class="gym-set-num">#${i + 1}</span>
              <div class="gym-input-wrap">
                <input type="number" inputmode="decimal" step="0.5" min="0" placeholder="${lastLoad && lastLoad.kg != null ? lastLoad.kg : "0"}"
                       value="${kgVal}" aria-label="Carga em kg da série ${i + 1} de ${escapeHtml(ex.name)}"
                       onchange="onGymInputChange('${escapeHtml(exKey)}', ${i}, ${totalSets}, '${escapeHtml(slug)}', 'kg', this.value)" />
                <span class="gym-input-unit">kg</span>
              </div>
              <div class="gym-input-wrap">
                <input type="number" inputmode="numeric" step="1" min="0" placeholder="${lastLoad && lastLoad.reps != null ? lastLoad.reps : "reps"}"
                       value="${repsVal}" aria-label="Repetições da série ${i + 1} de ${escapeHtml(ex.name)}"
                       onchange="onGymInputChange('${escapeHtml(exKey)}', ${i}, ${totalSets}, '${escapeHtml(slug)}', 'reps', this.value)" />
                <span class="gym-input-unit">reps</span>
              </div>
              <button type="button" class="gym-done-btn ${setDone ? "done" : ""}"
                      aria-pressed="${setDone}"
                      aria-label="Concluir série ${i + 1} de ${escapeHtml(ex.name)}"
                      onclick="toggleGymSet('${escapeHtml(exKey)}', ${i}, ${totalSets}, '${escapeHtml(slug)}')">
                ✓
              </button>
            </div>
          `;
        }
        html += "</div>";
        if (workSeconds || restSeconds) {
          html += `<div class="sets-row"><div class="timers">
            ${workSeconds ? timerButton(exKey + ":work", workSeconds, "Tempo", "work") : ""}
            ${restSeconds ? timerButton(exKey + ":rest", restSeconds, "Descanso", "") : ""}
          </div></div>`;
        }
      } else {
        html += `
          <div class="sets-row">
            <div class="sets-container">
              ${Array.from({ length: totalSets }, (_, i) => `
                <button type="button" class="set-btn ${i < completedSets ? "done" : ""}"
                        aria-pressed="${i < completedSets}"
                        aria-label="Série ${i + 1} de ${escapeHtml(ex.name)}"
                        onclick="toggleSet('${escapeHtml(exKey)}', ${i}, ${totalSets})">
                  ${i + 1}
                </button>
              `).join("")}
            </div>
            <div class="timers">
              ${workSeconds ? timerButton(exKey + ":work", workSeconds, "Tempo", "work") : ""}
              ${restSeconds ? timerButton(exKey + ":rest", restSeconds, "Descanso", "") : ""}
            </div>
          </div>
        `;
      }

      if (ex.note) {
        html += `<div class="exercise-note">${escapeHtml(ex.note)}</div>`;
      }
      html += "</div>";
    });

    html += "</section>";
  });

  main.innerHTML = html;
  updateWeekButtons();
  paintTimer();
}

function toggleSet(exKey, setIndex, totalSets) {
  const current = getCompletedSets(exKey);
  const next = current > setIndex ? setIndex : setIndex + 1;
  state.progress.sets[exKey] = Math.max(0, Math.min(totalSets, next));
  writeProgressPatch({ sets: { [exKey]: state.progress.sets[exKey] } });
  renderCurrentWeek();
  updateOverallProgress();
}

function onGymInputChange(exKey, setIndex, totalSets, slug, field, rawValue) {
  if (!state.progress.loads[exKey]) state.progress.loads[exKey] = {};
  const keyIdx = String(setIndex);
  const prev = state.progress.loads[exKey][keyIdx] || { kg: null, reps: null, done: false, at: 0 };
  const num = rawValue === "" ? null : Number(rawValue);
  const updated = { ...prev, [field]: isNaN(num) ? null : num, at: Date.now() };
  state.progress.loads[exKey][keyIdx] = updated;

  const patch = { loads: { [exKey]: { [keyIdx]: updated } } };
  if (updated.kg != null || updated.reps != null) {
    const last = { kg: updated.kg, reps: updated.reps, at: updated.at };
    state.progress.lastLoads[slug] = last;
    patch.lastLoads = { [slug]: last };
  }
  writeProgressPatch(patch);
}

function toggleGymSet(exKey, setIndex, totalSets, slug) {
  if (!state.progress.loads[exKey]) state.progress.loads[exKey] = {};
  const keyIdx = String(setIndex);
  const prev = state.progress.loads[exKey][keyIdx] || { kg: null, reps: null, done: false, at: 0 };
  const nextDone = !prev.done;
  const now = Date.now();
  const updated = { ...prev, done: nextDone, at: now };
  state.progress.loads[exKey][keyIdx] = updated;

  let doneCount = 0;
  for (let i = 0; i < totalSets; i++) {
    const item = state.progress.loads[exKey][String(i)];
    if (item && item.done) doneCount += 1;
  }
  state.progress.sets[exKey] = doneCount;

  const patch = {
    sets: { [exKey]: doneCount },
    loads: { [exKey]: { [keyIdx]: updated } }
  };
  if (nextDone && (updated.kg != null || updated.reps != null)) {
    const last = { kg: updated.kg, reps: updated.reps, at: now };
    state.progress.lastLoads[slug] = last;
    patch.lastLoads = { [slug]: last };
  }
  writeProgressPatch(patch);
  renderCurrentWeek();
  updateOverallProgress();
}

function toggleDay(dayId) {
  const week = getActiveWeeks()[getCurrentWeekIndex()];
  if (!week) return;
  const day = week.days.find((d) => d.id === dayId);
  if (!day) return;

  const allDone = day.exercises.every((ex, i) => {
    const s = Number(ex.sets) || 1;
    return getCompletedSets(makeExerciseKey(dayId, i)) >= s;
  });

  const setsPatch = {};
  const loadsPatch = {};
  const now = Date.now();

  day.exercises.forEach((ex, i) => {
    const s = Number(ex.sets) || 1;
    const exKey = makeExerciseKey(dayId, i);
    const val = allDone ? 0 : s;
    state.progress.sets[exKey] = val;
    setsPatch[exKey] = val;

    if (state.modality === "academia" && ex.tipo === "exercicio") {
      if (!state.progress.loads[exKey]) state.progress.loads[exKey] = {};
      loadsPatch[exKey] = {};
      for (let idx = 0; idx < s; idx++) {
        const prev = state.progress.loads[exKey][String(idx)] || { kg: null, reps: null };
        const item = { ...prev, done: !allDone, at: now };
        state.progress.loads[exKey][String(idx)] = item;
        loadsPatch[exKey][String(idx)] = item;
      }
    }
  });

  const patch = { sets: setsPatch };
  if (Object.keys(loadsPatch).length) patch.loads = loadsPatch;
  writeProgressPatch(patch);
  renderCurrentWeek();
  updateOverallProgress();
}

// ============================================================================
// Cronômetro e som
// ============================================================================
let activeTimer = null;
const TIMER_RING = 2 * Math.PI * 14;
let audioCtx = null;

function timerButton(key, seconds, name, extraClass) {
  const stroke = extraClass === "work" ? "#93c5fd" : "#22c55e";
  return `<button type="button" class="timer-btn ${extraClass}" data-key="${escapeHtml(key)}" data-name="${name}" data-seconds="${seconds}" aria-label="${name} ${formatTime(seconds)}" onclick="onTimerClick('${escapeHtml(key)}', ${seconds})">
    <svg class="timer-svg" viewBox="0 0 36 36" width="40" height="40" aria-hidden="true" style="transform:rotate(-90deg);flex:none">
      <circle class="timer-track" cx="18" cy="18" r="14" fill="none" stroke="#334155" stroke-width="3"></circle>
      <circle class="timer-ring" cx="18" cy="18" r="14" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-dasharray="87.96"></circle>
    </svg>
    <span class="timer-copy" style="display:flex;flex-direction:column;line-height:1.05;text-align:left">
      <span class="timer-name" style="font-size:11px;color:#94a3b8">${name}</span>
      <span class="timer-time" style="font-size:14px;font-weight:700">${formatTime(seconds)}</span>
    </span>
  </button>`;
}

function firstSeconds(text) {
  const match = String(text || "").match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

function formatTime(total) {
  const seconds = Math.max(0, Number(total) || 0);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m + ":" + String(s).padStart(2, "0");
}

function audioContext() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function playTone(ctx, frequency, start, duration, volume) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "square";
  osc.frequency.value = frequency;
  const vol = volume == null ? 0.55 : volume;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function beep() {
  try {
    const ctx = audioContext();
    const now = ctx.currentTime;
    playTone(ctx, 880, now, 0.16, 0.6);
    playTone(ctx, 1320, now + 0.02, 0.14, 0.45);
    playTone(ctx, 880, now + 0.28, 0.16, 0.65);
    playTone(ctx, 1320, now + 0.30, 0.14, 0.5);
    playTone(ctx, 988, now + 0.56, 0.22, 0.7);
    playTone(ctx, 1480, now + 0.58, 0.28, 0.55);
  } catch (e) {}
}

function stopTimer() {
  if (activeTimer && activeTimer.interval) clearInterval(activeTimer.interval);
  activeTimer = null;
  paintTimer();
}

function onTimerClick(key, seconds) {
  try { audioContext(); } catch (e) {}
  if (activeTimer && activeTimer.key === key && activeTimer.interval) {
    stopTimer();
    return;
  }
  if (activeTimer && activeTimer.interval) clearInterval(activeTimer.interval);
  activeTimer = { key, remaining: seconds, total: seconds, interval: null };
  activeTimer.interval = setInterval(() => {
    activeTimer.remaining -= 1;
    if (activeTimer.remaining <= 0) {
      clearInterval(activeTimer.interval);
      activeTimer.interval = null;
      activeTimer.remaining = 0;
      beep();
    }
    paintTimer();
  }, 1000);
  paintTimer();
}

function paintTimer() {
  document.querySelectorAll(".timer-btn").forEach((btn) => {
    const key = btn.dataset.key;
    const time = btn.querySelector(".timer-time");
    const ring = btn.querySelector(".timer-ring");
    const total = Number(btn.dataset.seconds) || 1;
    const mine = activeTimer && activeTimer.key === key;
    const remaining = mine ? activeTimer.remaining : total;
    const used = mine ? activeTimer.total : total;
    const ratio = Math.max(0, Math.min(1, remaining / used));
    if (ring) ring.style.strokeDashoffset = String(TIMER_RING * (1 - ratio));
    if (!mine) {
      btn.classList.remove("running", "finished");
      if (time) time.textContent = formatTime(total);
      return;
    }
    if (remaining <= 0) {
      btn.classList.remove("running");
      btn.classList.add("finished");
      if (time) time.textContent = "Fim";
      return;
    }
    btn.classList.add("running");
    btn.classList.remove("finished");
    if (time) time.textContent = formatTime(remaining);
  });
}

// ============================================================================
// Modal de Vídeo (com suporte a ?t= -> &start=)
// ============================================================================
function openVideo(url) {
  const modal = document.getElementById("video-modal");
  const container = document.getElementById("video-container");

  let videoId = "";
  if (url.includes("youtube.com/watch?v=")) {
    videoId = url.split("v=")[1].split("&")[0];
  } else if (url.includes("youtu.be/")) {
    videoId = url.split("youtu.be/")[1].split("?")[0];
  } else if (url.includes("youtube.com/shorts/")) {
    videoId = url.split("shorts/")[1].split("?")[0];
  }

  container.innerHTML = "";
  if (!videoId) {
    container.innerHTML = '<p style="padding:20px">Link de vídeo inválido</p>';
    modal.classList.remove("hidden");
    return;
  }

  const startSec = Rec.extractStartSeconds(url);
  const startParam = startSec > 0 ? "&start=" + startSec : "";

  const iframe = document.createElement("iframe");
  iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0${startParam}`;
  iframe.title = "Vídeo do exercício";
  iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  iframe.allowFullscreen = true;
  container.appendChild(iframe);

  let fallback = document.getElementById("video-fallback");
  if (!fallback) {
    fallback = document.createElement("a");
    fallback.id = "video-fallback";
    fallback.target = "_blank";
    fallback.rel = "noopener";
    fallback.style.cssText = "display:block;text-align:center;padding:12px;color:#93c5fd;background:#0f172a;";
    container.parentElement.appendChild(fallback);
  }
  fallback.href = url;
  fallback.textContent = "Abrir no YouTube";

  modal.classList.remove("hidden");
}

function closeVideoModal() {
  document.getElementById("video-modal").classList.add("hidden");
  document.getElementById("video-container").innerHTML = "";
}

// ============================================================================
// View: Perfil & Onboarding + Recomendação de Nível
// ============================================================================
function renderPerfilView() {
  const container = document.getElementById("view-perfil");
  if (!container) return;

  const p = state.profile || {};
  const onboarding = !isProfileComplete(p);
  const parq = Array.isArray(p.parq) ? p.parq : Rec.PARQ_QUESTIONS.map(() => false);
  const chosenAcadLevel = state.levels.academia;

  container.innerHTML = `
    <div class="panel-card">
      <h2>${onboarding ? "Bem-vindo! Monte seu perfil" : "Meu Perfil"}</h2>
      <p class="muted">
        ${onboarding
          ? "Preencha seus dados para ajustarmos a divisão da Academia (masculino/feminino) e sugerirmos o melhor nível inicial."
          : "Atualize seus dados sempre que sua rotina, peso ou experiência mudarem."}
      </p>

      <form id="profile-form" class="form-stack">
        <div class="field">
          <label for="pf-nome">Nome</label>
          <input id="pf-nome" type="text" required placeholder="Como deseja ser chamado(a)" value="${escapeHtml(p.nome || "")}" />
        </div>

        <div class="form-grid-2">
          <div class="field">
            <label for="pf-nasc">Data de nascimento</label>
            <input id="pf-nasc" type="date" required value="${escapeHtml(p.dataNascimento || "")}" />
          </div>
          <div class="field">
            <label for="pf-sexo">Sexo (define a divisão da Academia)</label>
            <select id="pf-sexo" required>
              <option value="masculino" ${p.sexo !== "feminino" ? "selected" : ""}>Masculino</option>
              <option value="feminino" ${p.sexo === "feminino" ? "selected" : ""}>Feminino</option>
            </select>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="field">
            <label for="pf-peso">Peso (kg)</label>
            <input id="pf-peso" type="number" step="0.1" min="20" max="300" required placeholder="Ex.: 75" value="${p.peso != null ? escapeHtml(p.peso) : ""}" />
          </div>
          <div class="field">
            <label for="pf-altura">Altura (cm)</label>
            <input id="pf-altura" type="number" step="1" min="90" max="240" required placeholder="Ex.: 175" value="${p.altura != null ? escapeHtml(p.altura) : ""}" />
          </div>
        </div>

        <div id="pf-imc-box" class="imc-preview"></div>

        <div class="field ${p.sexo === "feminino" ? "" : "hidden"}" id="pf-gestante-wrap">
          <label>
            <input id="pf-gestante" type="checkbox" ${p.gestante ? "checked" : ""} />
            Estou gestante no momento
          </label>
        </div>

        <div class="field">
          <label for="pf-exp">Experiência com musculação</label>
          <select id="pf-exp">
            ${Rec.EXPERIENCE_OPTIONS.map((opt) => `
              <option value="${opt.value}" ${(p.experiencia || "nunca") === opt.value ? "selected" : ""}>${escapeHtml(opt.label)}</option>
            `).join("")}
          </select>
        </div>

        <div class="field">
          <label>Questionário de prontidão física (PAR-Q+)</label>
          <div class="parq-list">
            ${Rec.PARQ_QUESTIONS.map((q, idx) => `
              <div class="parq-item">
                <div class="parq-q">${idx + 1}. ${escapeHtml(q)}</div>
                <div class="parq-radios">
                  <label><input type="radio" name="parq-${idx}" value="nao" ${!parq[idx] ? "checked" : ""} /> Não</label>
                  <label><input type="radio" name="parq-${idx}" value="sim" ${parq[idx] ? "checked" : ""} /> Sim</label>
                </div>
              </div>
            `).join("")}
          </div>
        </div>

        <div id="pf-rec-box" class="rec-box"></div>

        <div class="field">
          <label for="pf-chosen-level">Nível escolhido para iniciar na Academia (você pode aceitar a sugestão ou escolher outro)</label>
          <select id="pf-chosen-level">
            ${Rec.LEVEL_TITLES.map((title, idx) => `
              <option value="${idx}" ${idx === chosenAcadLevel ? "selected" : ""}>${escapeHtml(title)}</option>
            `).join("")}
          </select>
        </div>

        <div id="pf-status" class="alert-box hidden"></div>

        <button type="submit" class="btn-primary">${onboarding ? "Salvar perfil e ir para os treinos" : "Salvar alterações do perfil"}</button>
      </form>
    </div>
  `;

  let userTouchedLevel = !onboarding;
  const form = document.getElementById("profile-form");
  const levelSelect = document.getElementById("pf-chosen-level");
  levelSelect.addEventListener("change", () => {
    userTouchedLevel = true;
  });

  function readDraftProfile() {
    const sexo = document.getElementById("pf-sexo").value;
    const parqValues = Rec.PARQ_QUESTIONS.map((_, idx) => {
      const checked = form.querySelector(`input[name="parq-${idx}"]:checked`);
      return checked ? checked.value === "sim" : false;
    });
    return {
      nome: document.getElementById("pf-nome").value.trim(),
      dataNascimento: document.getElementById("pf-nasc").value,
      sexo,
      peso: Number(document.getElementById("pf-peso").value) || null,
      altura: Number(document.getElementById("pf-altura").value) || null,
      gestante: sexo === "feminino" ? document.getElementById("pf-gestante").checked : false,
      experiencia: document.getElementById("pf-exp").value,
      parq: parqValues
    };
  }

  function updateLivePreview() {
    const draft = readDraftProfile();
    document.getElementById("pf-gestante-wrap").classList.toggle("hidden", draft.sexo !== "feminino");

    const age = Rec.computeAge(draft.dataNascimento);
    const imc = Rec.computeIMC(draft.peso, draft.altura);
    const imcBox = document.getElementById("pf-imc-box");

    if (imc) {
      const ageTxt = age != null ? `Idade: <strong>${age} anos</strong> · ` : "";
      imcBox.innerHTML = `
        <div>${ageTxt}IMC estimado: <strong>${imc.value.toFixed(1).replace(".", ",")}</strong> (${escapeHtml(imc.category)})</div>
        <div class="imc-note">Aviso (AMA/OMS): o IMC é um indicador populacional e <strong>não mede composição corporal nem aptidão física</strong> individual.</div>
      `;
    } else {
      imcBox.innerHTML = `
        <div>Informe peso e altura para calcular o IMC.</div>
        <div class="imc-note">Aviso (AMA/OMS): o IMC é um indicador populacional e não mede aptidão física individual.</div>
      `;
    }

    const rec = Rec.recommendLevel(draft);
    if (!userTouchedLevel) {
      levelSelect.value = String(rec.levelIndex);
    }

    const recBox = document.getElementById("pf-rec-box");
    const warningsHtml = rec.warnings.map((w) => `<div class="alert-box alert-warning" style="margin-top:8px;margin-bottom:0">${escapeHtml(w)}</div>`).join("");
    recBox.innerHTML = `
      <div style="font-size:0.8rem;color:#94a3b8">Sugestão de nível inicial para Academia</div>
      <div class="rec-level">${escapeHtml(rec.levelTitle)}${rec.supervised ? " (com supervisão)" : ""}${rec.noScale ? " (plano adaptado)" : ""}</div>
      <ul class="rec-reasons">
        ${rec.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}
      </ul>
      ${warningsHtml}
    `;
  }

  form.addEventListener("input", updateLivePreview);
  form.addEventListener("change", updateLivePreview);
  updateLivePreview();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const draft = readDraftProfile();
    const statusBox = document.getElementById("pf-status");
    if (!draft.nome || !draft.dataNascimento || !draft.peso || !draft.altura) {
      statusBox.className = "alert-box alert-warning";
      statusBox.textContent = "Preencha nome, data de nascimento, peso e altura para continuar.";
      return;
    }

    const rec = Rec.recommendLevel(draft);
    const chosenLevel = clampLevel(levelSelect.value);
    state.levels.academia = chosenLevel;

    const fullProfile = {
      ...draft,
      recommendedLevel: rec.levelId,
      prefs: {
        modality: state.modality,
        levels: { ...state.levels },
        weeks: { ...state.weeks }
      },
      updatedAt: Date.now()
    };

    state.profile = fullProfile;
    localStorage.setItem(storageKey("profile", currentUser.uid), JSON.stringify(fullProfile));
    localStorage.setItem(storageKey("prefs", currentUser.uid), JSON.stringify(fullProfile.prefs));
    updateUserGreeting();

    if (db) {
      db.collection("users").doc(currentUser.uid).set(fullProfile, { merge: true }).catch(() => {});
    }

    statusBox.className = "alert-box alert-success";
    statusBox.textContent = "Perfil salvo com sucesso!";

    if (onboarding) {
      navigateTo("treino");
    }
  });
}

// ============================================================================
// View: Tutoriais + Como Usar
// ============================================================================
function renderTutoriaisView() {
  const container = document.getElementById("view-tutoriais");
  if (!container || typeof TUTORIALS_DATA === "undefined") return;

  const list = TUTORIALS_DATA[tutorialModality] || [];
  const groups = ["todos", ...Array.from(new Set(list.map((i) => i.grupo))).sort()];
  if (!groups.includes(tutorialGroup)) tutorialGroup = "todos";

  const q = tutorialSearch.trim().toLowerCase();
  const filtered = list.filter((item) => {
    const matchGroup = tutorialGroup === "todos" || item.grupo === tutorialGroup;
    const matchQuery = !q || item.name.toLowerCase().includes(q) || (item.note || "").toLowerCase().includes(q) || item.grupo.toLowerCase().includes(q);
    return matchGroup && matchQuery;
  });

  const comoUsarHtml = (typeof COMO_USAR_DATA !== "undefined" ? COMO_USAR_DATA : [])
    .map((g) => `<div><strong>${escapeHtml(g.titulo)}</strong><p>${escapeHtml(g.texto)}</p></div>`)
    .join("");

  container.innerHTML = `
    <details class="guide-details">
      <summary>Como usar o app (login, perfil, progressão e deload)</summary>
      <div class="guide-list">${comoUsarHtml}</div>
    </details>

    <div class="modality-switch" role="group" aria-label="Modalidade dos tutoriais">
      <button type="button" class="modality-btn ${tutorialModality === "academia" ? "active" : ""}" data-tut-mod="academia" aria-pressed="${tutorialModality === "academia"}">Academia (${TUTORIALS_DATA.academia.length})</button>
      <button type="button" class="modality-btn ${tutorialModality === "calistenia" ? "active" : ""}" data-tut-mod="calistenia" aria-pressed="${tutorialModality === "calistenia"}">Calistenia (${TUTORIALS_DATA.calistenia.length})</button>
    </div>

    <div class="filter-bar">
      <div class="filter-row">
        <input id="tut-search" type="search" placeholder="Buscar exercício ou grupo…" value="${escapeHtml(tutorialSearch)}" aria-label="Buscar exercício" />
        <select id="tut-group" aria-label="Filtrar por grupo muscular">
          ${groups.map((g) => `<option value="${escapeHtml(g)}" ${g === tutorialGroup ? "selected" : ""}>${g === "todos" ? "Todos os grupos" : escapeHtml(g)}</option>`).join("")}
        </select>
      </div>
    </div>

    <p style="font-size:0.8rem;color:#94a3b8;margin-bottom:10px">Mostrando ${filtered.length} de ${list.length} exercícios</p>

    ${filtered.map((item) => `
      <article class="tutorial-card">
        <div class="exercise-header">
          <div>
            <div class="exercise-name">${escapeHtml(item.name)}</div>
            ${item.note ? `<div style="font-size:0.75rem;color:#94a3b8">${escapeHtml(item.note)}</div>` : ""}
          </div>
          ${item.video ? `<button type="button" class="video-btn" aria-label="Assistir vídeo de ${escapeHtml(item.name)}" onclick="openVideo('${escapeHtml(item.video)}')">▶ Vídeo</button>` : ""}
        </div>
        <div class="badge-row">
          ${item.tipo === "aquecimento" ? '<span class="chip chip-warmup">Aquecimento</span>' : ""}
          <span class="chip">${escapeHtml(item.grupo)}</span>
          ${item.equipamento ? `<span class="chip">${escapeHtml(item.equipamento)}</span>` : ""}
        </div>
        <ul class="tutorial-bullets">
          <li><strong>Execução:</strong> ${escapeHtml(item.exec)}</li>
          <li><strong>Respiração:</strong> ${escapeHtml(item.resp)}</li>
          <li><strong>Erros comuns:</strong> ${escapeHtml(item.erros)}</li>
        </ul>
      </article>
    `).join("")}
  `;

  container.querySelectorAll("[data-tut-mod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      tutorialModality = btn.dataset.tutMod;
      tutorialGroup = "todos";
      renderTutoriaisView();
    });
  });

  const searchInput = document.getElementById("tut-search");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      tutorialSearch = e.target.value;
      renderTutoriaisView();
      const restored = document.getElementById("tut-search");
      if (restored) {
        restored.focus();
        restored.setSelectionRange(restored.value.length, restored.value.length);
      }
    });
  }

  const groupSelect = document.getElementById("tut-group");
  if (groupSelect) {
    groupSelect.addEventListener("change", (e) => {
      tutorialGroup = e.target.value;
      renderTutoriaisView();
    });
  }
}

// ============================================================================
// View: Fontes Científicas
// ============================================================================
function renderFontesView() {
  const container = document.getElementById("view-fontes");
  if (!container || typeof FONTES_DATA === "undefined") return;

  container.innerHTML = `
    <div class="panel-card">
      <h2>Fontes e Referências</h2>
      <p class="muted">Pesquisa atualizada em ${escapeHtml(FONTES_DATA.atualizacao)}. ${escapeHtml(FONTES_DATA.notaGeral)}</p>
    </div>

    ${FONTES_DATA.secoes.map((sec) => `
      <div class="panel-card">
        <h2>${escapeHtml(sec.titulo)}</h2>
        ${sec.itens.map((it) => `
          <div class="source-item">
            <div class="source-title">
              ${it.url
                ? `<a href="${escapeHtml(it.url)}" target="_blank" rel="noopener">${escapeHtml(it.titulo)}</a>`
                : escapeHtml(it.titulo)}
            </div>
            <div class="source-note">${escapeHtml(it.nota)}</div>
          </div>
        `).join("")}
      </div>
    `).join("")}
  `;
}
