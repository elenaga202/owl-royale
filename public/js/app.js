import { drawArena, renderScoreboard, formatTime } from "./arena.js";
import { createJoystick } from "./joystick.js";
import { createBackgroundMusic } from "./music.js";

const socket = window.io();
const $ = id => document.getElementById(id);
const backgroundMusic = createBackgroundMusic();
const captureIcon = document.createElement("img");
captureIcon.src = "/assets/icons/pokeball_captured.gif";
captureIcon.alt = "";
captureIcon.className = "capture-icon";
const sounds = {
  collision: new Audio("/assets/sounds/choque.mp3"),
  finish: new Audio("/assets/sounds/FinPartida.mp3"),
  captureClick: new Audio("/assets/sounds/click.mp3"),
  ink: new Audio("/assets/sounds/pop.mp3"),
  capture: new Audio("/assets/sounds/pokeball_open.wav")
};
Object.values(sounds).forEach(sound => {
  sound.preload = "auto";
  sound.volume = 0.7;
});
const screens = ["home", "lobby", "controller", "display"];
let room = null, myId = null, isHost = false, role = null, currentState = null;
let myTeamId = null, myAxis = null, input = { x: 0, y: 0 }, inputTimer = null, toastTimer = null;
let soundEffectsEnabled = true;
let isCaptured = false;
let hasStartedGame = false;
let countdownInterval = null;
let practiceFrame = null;
let practiceLastFrame = 0;
let practiceInput = { x: 0, y: 0 };
let practicePosition = { x: 240, y: 90 };
let practiceTeamColor = "#f6c945";
let practicePartnerJoined = false;
let practicePartnerRequested = false;
let practicePartnerActive = false;
let practiceJoinPending = false;
let practicePartnerName = null;
let hostLobbyPreview = false;
let fallbackFullscreenTarget = null;
let fullscreenTransition = false;
let mobileGameViewRequested = false;

function showScreen(name) { screens.forEach(s => $(s).classList.toggle("active", s === name)); role = name; }
function toast(message) { const el = $("toast"); el.textContent = message; el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2600); }
function updatePracticePartnerControls() {
  const controls = $("practicePartnerControls");
  const button = $("practicePartnerBtn");
  const status = $("practicePartnerStatus");
  const me = (currentState?.players || []).find(player => player.id === myId);
  const partner = (currentState?.players || []).find(player =>
    player.teamId === myTeamId && player.id !== myId
  );
  const enabled = role === "controller" && currentState?.mode === "dual" &&
    currentState.phase === "lobby";
  controls.classList.toggle("hidden", !enabled);
  if (!enabled) return;

  const partnerName = partner?.name || practicePartnerName || "tu pareja";
  const blockedByReady = Boolean(me?.ready && !isHost && !practicePartnerJoined);
  button.disabled = practiceJoinPending || !partner || blockedByReady;
  button.textContent = practicePartnerJoined
    ? practicePartnerActive ? "Salir de la prueba compartida" : "Cancelar solicitud"
    : practicePartnerRequested ? "Unirme a la prueba" : "Probar con mi pareja";

  if (!partner) {
    status.textContent = "La prueba en pareja estará disponible cuando se una tu compañero.";
  } else if (blockedByReady) {
    status.textContent = "Quita «listo» para empezar la prueba compartida.";
  } else if (practicePartnerActive) {
    status.textContent = `¡Prueba compartida activa con ${partnerName}! Ambos movéis el mismo búho.`;
  } else if (practicePartnerJoined) {
    status.textContent = `Esperando a ${partnerName}. Puedes seguir probando tu eje por tu cuenta.`;
  } else if (practicePartnerRequested) {
    status.textContent = `${partnerName} está esperando para probar contigo.`;
  } else {
    status.textContent = `Cada uno controla un eje del mismo búho (${myAxis === "vertical" ? "vertical" : "horizontal"} + ${partner.axis === "vertical" ? "vertical" : "horizontal"}).`;
  }
}
function playSound(name) {
  if (!soundEffectsEnabled && name !== "finish") return;
  const sound = sounds[name];
  const playback = sound.cloneNode();
  playback.volume = sound.volume;
  playback.play().catch(error => console.warn(`Could not play ${name} sound:`, error));
}
function updateAudioButtons() {
  ["controllerMusicToggle", "displayMusicToggle"].forEach(id => {
    const button = $(id);
    button.textContent = `♫ Música: ${backgroundMusic.enabled ? "sí" : "no"}`;
    button.setAttribute("aria-label", backgroundMusic.enabled ? "Desactivar música" : "Activar música");
    button.setAttribute("aria-pressed", String(backgroundMusic.enabled));
    button.disabled = !backgroundMusic.available;
  });
  ["controllerEffectsToggle", "displayEffectsToggle"].forEach(id => {
    const button = $(id);
    button.textContent = `🔊 Efectos: ${soundEffectsEnabled ? "sí" : "no"}`;
    button.setAttribute("aria-label", soundEffectsEnabled ? "Desactivar efectos de sonido" : "Activar efectos de sonido");
    button.setAttribute("aria-pressed", String(soundEffectsEnabled));
  });
}
function unlockBackgroundMusic() {
  backgroundMusic.unlock().catch(error => console.warn("Could not start background music:", error));
}
document.addEventListener("pointerdown", unlockBackgroundMusic);
document.addEventListener("keydown", unlockBackgroundMusic);
["controllerMusicToggle", "displayMusicToggle"].forEach(id => {
  $(id).addEventListener("click", () => {
    backgroundMusic.setEnabled(!backgroundMusic.enabled);
    updateAudioButtons();
    if (backgroundMusic.enabled) unlockBackgroundMusic();
  });
});
["controllerEffectsToggle", "displayEffectsToggle"].forEach(id => {
  $(id).addEventListener("click", () => {
    soundEffectsEnabled = !soundEffectsEnabled;
    updateAudioButtons();
  });
});
updateAudioButtons();
function askName(defaultName = "Piloto") { const value = prompt("¿Cómo te llamas?", defaultName); return value === null ? null : (value || defaultName).trim().slice(0, 16); }
function escapeHtml(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function getFullscreenElement() { return document.fullscreenElement || document.webkitFullscreenElement || fallbackFullscreenTarget; }
function updateFullscreenButtons() {
  document.querySelectorAll(".fullscreen-btn").forEach(button => {
    const target = button.closest(".arena-wrap, .mobile-arena-wrap");
    const active = !!target && (
      getFullscreenElement() === target ||
      ((getFullscreenElement() === document.documentElement || getFullscreenElement() === document) &&
        !!target.closest("#controller")) ||
      (document.body.classList.contains("mobile-fullscreen-fallback") && !!target.closest("#controller"))
    );
    button.textContent = active ? "×" : "⛶";
    button.setAttribute("aria-label", active ? "Salir de pantalla completa" : "Activar pantalla completa");
    button.title = active ? "Salir de pantalla completa" : "Pantalla completa";
    button.setAttribute("aria-pressed", String(active));
  });
  document.body.classList.toggle("fullscreen-fallback-active", !!fallbackFullscreenTarget);
}
function alignMobileArenaOverlays() {
  const canvas = $("playerArena");
  const wrapper = canvas.parentElement;
  const fullscreenButton = wrapper.querySelector(".fullscreen-btn");
  const inkObscuration = wrapper.querySelector(".ink-obscuration");
  const canvasRect = canvas.getBoundingClientRect();
  const wrapperRect = wrapper.getBoundingClientRect();
  if (!canvasRect.width || !canvasRect.height || !wrapperRect.width || !wrapperRect.height) return;

  fullscreenButton.style.right = `${Math.max(0, wrapperRect.right - canvasRect.right + 10)}px`;
  fullscreenButton.style.top = `${Math.max(0, canvasRect.top - wrapperRect.top + 10)}px`;
  inkObscuration.style.left = `${canvasRect.left - wrapperRect.left}px`;
  inkObscuration.style.top = `${canvasRect.top - wrapperRect.top}px`;
  inkObscuration.style.right = "auto";
  inkObscuration.style.bottom = "auto";
  inkObscuration.style.width = `${canvasRect.width}px`;
  inkObscuration.style.height = `${canvasRect.height}px`;
}
function scheduleMobileArenaOverlayAlignment() {
  window.requestAnimationFrame(alignMobileArenaOverlays);
}
function setFallbackFullscreen(target) {
  fallbackFullscreenTarget = target;
  target.classList.add("fullscreen-fallback");
  updateFullscreenButtons();
  scheduleMobileArenaOverlayAlignment();
  toast("El navegador no permite pantalla completa nativa; se usa la vista inmersiva.");
}
function clearFallbackFullscreen() {
  if (!fallbackFullscreenTarget) return;
  fallbackFullscreenTarget.classList.remove("fullscreen-fallback");
  fallbackFullscreenTarget = null;
  updateFullscreenButtons();
  scheduleMobileArenaOverlayAlignment();
}
function isMobileScreen() {
  return window.matchMedia("(max-width: 700px)").matches;
}
async function lockLandscapeOrientation() {
  const orientation = window.screen?.orientation;
  if (!isMobileScreen() || typeof orientation?.lock !== "function") return;
  try {
    await orientation.lock("landscape");
  } catch (error) {
    console.warn("Could not lock screen orientation to landscape:", error);
  }
}
function prepareMobileGameView() {
  if (!isMobileScreen()) return;
  mobileGameViewRequested = true;
  document.body.classList.add("mobile-game-fullscreen");
  scheduleMobileArenaOverlayAlignment();

  const root = document.documentElement;
  const requestFullscreen = root.requestFullscreen || root.webkitRequestFullscreen;
  if (document.fullscreenElement === root || document.webkitFullscreenElement === root) {
    lockLandscapeOrientation();
    return;
  }
  if (!requestFullscreen) {
    document.body.classList.add("mobile-fullscreen-fallback");
    $("readyStatus").textContent = "Pantalla completa no disponible. Gira el móvil para jugar en horizontal.";
    return;
  }

  try {
    Promise.resolve(requestFullscreen.call(root))
      .then(lockLandscapeOrientation)
      .catch(error => {
        console.warn("Could not enter fullscreen for the mobile game:", error);
        document.body.classList.add("mobile-fullscreen-fallback");
        $("readyStatus").textContent = "Pantalla completa no disponible. Gira el móvil para jugar en horizontal.";
      });
  } catch (error) {
    console.warn("Could not enter fullscreen for the mobile game:", error);
    document.body.classList.add("mobile-fullscreen-fallback");
    $("readyStatus").textContent = "Pantalla completa no disponible. Gira el móvil para jugar en horizontal.";
  }
}
function handleFullscreenChange() {
  if (!document.fullscreenElement && !document.webkitFullscreenElement) {
    window.screen?.orientation?.unlock?.();
    mobileGameViewRequested = false;
    document.body.classList.remove("mobile-game-fullscreen");
  } else if (mobileGameViewRequested) {
    document.body.classList.add("mobile-game-fullscreen");
  }
  updateFullscreenButtons();
  scheduleMobileArenaOverlayAlignment();
}
async function toggleFullscreen(button) {
  const target = button.closest(".arena-wrap, .mobile-arena-wrap");
  if (!target || fullscreenTransition) return;
  fullscreenTransition = true;
  try {
    if (document.body.classList.contains("mobile-fullscreen-fallback") && target.closest("#controller")) {
      document.body.classList.remove("mobile-fullscreen-fallback");
      document.body.classList.remove("mobile-game-fullscreen");
      mobileGameViewRequested = false;
      updateFullscreenButtons();
      return;
    }

    if (fallbackFullscreenTarget === target) {
      clearFallbackFullscreen();
      return;
    }

    const activeElement = document.fullscreenElement || document.webkitFullscreenElement;
    if ((activeElement === document.documentElement || activeElement === document) &&
      target.closest("#controller")) {
      const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
      if (!exitFullscreen) {
        toast("No se pudo salir de la pantalla completa.");
        return;
      }
      try {
        await exitFullscreen.call(document);
      } catch (error) {
        console.error("Failed to exit fullscreen:", error);
        toast("No se pudo salir de la pantalla completa.");
      }
      return;
    }
    if (activeElement === target) {
      const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
      if (!exitFullscreen) {
        toast("No se pudo salir de la pantalla completa.");
        return;
      }
      try {
        await exitFullscreen.call(document);
      } catch (error) {
        console.error("Failed to exit fullscreen:", error);
        toast("No se pudo salir de la pantalla completa.");
      }
      return;
    }

    if (activeElement) {
      toast("Hay otra pantalla completa activa.");
      return;
    }

    const requestFullscreen = target.requestFullscreen || target.webkitRequestFullscreen;
    if (!requestFullscreen) {
      setFallbackFullscreen(target);
      return;
    }
    try {
      await requestFullscreen.call(target);
      await lockLandscapeOrientation();
    } catch (error) {
      console.warn("Native fullscreen unavailable; using immersive mode:", error);
      setFallbackFullscreen(target);
    }
  } finally {
    fullscreenTransition = false;
  }
}
document.querySelectorAll(".fullscreen-btn").forEach(button => {
  button.addEventListener("click", () => toggleFullscreen(button));
});
document.addEventListener("fullscreenchange", handleFullscreenChange);
document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
window.addEventListener("resize", scheduleMobileArenaOverlayAlignment);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && fallbackFullscreenTarget) clearFallbackFullscreen();
});

function updateRoom(data) {
  currentState = data; room = data.code; isHost = data.hostId === myId;
  const isIndividual = data.mode === "individual";
  $("lobbyCode").textContent = room; $("displayCode").textContent = "SALA " + room;
  $("displayLobbyCode").textContent = room; $("controllerRoom").textContent = "SALA " + room;
  $("lobbyDescription").textContent = isIndividual
    ? "En modo individual, cada persona controla por completo un búho. No hace falta llenar todos los búhos."
    : "Formad parejas: cada búho necesita un piloto vertical y otro horizontal. No hace falta llenar todos los búhos.";
  $("controllerModeHint").textContent = isIndividual
    ? "Tu plaza se asignará automáticamente. En modo individual, cada persona controla un búho."
    : "Tu plaza se asignará automáticamente. Cada búho necesita dos pilotos: uno vertical y otro horizontal.";
  $("controllerTip").textContent = isIndividual
    ? "¡Controlas todo el movimiento! Recoge notas, discos y txakoli."
    : "¡Coordínate con tu compañero! Recoged notas, discos y txakoli.";
  $("displayModeHint").textContent = isIndividual
    ? "Hasta cuatro búhos · Una persona por equipo · ¡Control total del movimiento!"
    : "Hasta cuatro búhos · Dos pilotos por equipo · ¡Preparad los ejes!";
  $("startBtn").classList.toggle("hidden", !isHost);
  $("viewerStartBtn").classList.toggle("hidden", !isHost || role !== "display" || data.phase !== "lobby");
  $("lobbyHint").textContent = isIndividual
    ? "Cada persona controla un búho; todos los jugadores presentes deben estar listos."
    : isHost
      ? "Cada búho que juegue necesita sus dos pilotos listos; no hace falta llenar todos los búhos."
      : "Busca tu compañero de búho; no es necesario llenar los demás equipos.";
  const me = (data.players || []).find(p => p.id === myId);
  $("playerSlots").innerHTML = ""; $("displayPlayers").innerHTML = "";
  (data.teams || []).forEach(team => {
    const card = document.createElement("div"); card.className = `team-slot-card${isIndividual ? " individual" : ""}`;
    card.style.setProperty("--team-color", team.color);
    if (me?.teamId === team.id) card.classList.add("my-team");
    const pilotAxes = isIndividual ? ["individual"] : ["vertical", "horizontal"];
    const pilots = pilotAxes.map(axis => {
      if (axis === "individual") {
        const p = team.pilots?.individual;
        return `<div class="pilot-slot${p?.id === myId ? " my-pilot" : ""}${p?.ready ? " ready" : ""}"><span>🕹 Control total</span><strong>${p ? escapeHtml(p.name) : "Plaza libre"}</strong><small>${p ? (p.ready ? "LISTO" : "PREPARÁNDOSE") : "Esperando jugador"}</small></div>`;
      }
      const p = team.pilots?.[axis];
      const axisLabel = axis === "vertical" ? "↕ Vertical" : "↔ Horizontal";
      return `<div class="pilot-slot${p?.id === myId ? " my-pilot" : ""}${p?.ready ? " ready" : ""}"><span>${axisLabel}</span><strong>${p ? escapeHtml(p.name) : "Plaza libre"}</strong><small>${p ? (p.ready ? "LISTO" : "PREPARÁNDOSE") : "Esperando piloto"}</small></div>`;
    }).join("");
    const teamReady = isIndividual
      ? Boolean(team.pilots?.individual?.ready)
      : Boolean(team.pilots?.vertical?.ready && team.pilots?.horizontal?.ready);
    card.innerHTML = `<h3 class="team-identity"><span class="team-owl" aria-hidden="true">🦉</span><span>${escapeHtml(team.name)}</span>${teamReady ? '<span class="team-ready">LISTO</span>' : ""}</h3><div class="pilot-slots">${pilots}</div>`;
    $("playerSlots").appendChild(card);
    const d = document.createElement("div");
    d.className = `display-player${me?.teamId === team.id ? " my-team" : ""}`;
    d.style.setProperty("--team-color", team.color);
    d.innerHTML = `<span class="display-team-owl" aria-hidden="true">🦉</span><span class="display-team-name">${escapeHtml(team.name)}</span><span class="display-team-pilots">${isIndividual
      ? "🕹 " + escapeHtml(team.pilots?.individual?.name || "Plaza libre")
      : "↕ " + escapeHtml(team.pilots?.vertical?.name || "Libre") + " · ↔ " + escapeHtml(team.pilots?.horizontal?.name || "Libre")}</span>`;
    $("displayPlayers").appendChild(d);
  });
  if (me) {
    const axisChanged = myAxis !== me.axis;
    myTeamId = me.teamId; myAxis = me.axis;
    $("myName").textContent = me.name; $("myScore").textContent = me.score;
    $("myTeam").textContent = me.teamName;
    const myTeam = (data.teams || []).find(team => team.id === me.teamId);
    if (myTeam) {
      practiceTeamColor = myTeam.color;
      $("myTeam").style.setProperty("--team-color", myTeam.color);
      $("waitingTeam").style.setProperty("--team-color", myTeam.color);
      $("waitingTeamName").textContent = me.teamName || myTeam.name;
      $("waitingTeam").classList.remove("hidden");
      $("waitingDefaultOwl").classList.add("hidden");
      $("controllerTeamBanner").style.setProperty("--team-color", myTeam.color);
      $("controllerTeamName").textContent = me.teamName || myTeam.name;
      $("controllerTeamBanner").classList.remove("hidden");
    }
    if (axisChanged && role === "controller" && !hasStartedGame) {
      practiceControls.configure(myAxis);
    }
    $("myRole").textContent = me.axis === "both" ? "CONTROL TOTAL · ↑ ↓ ← →"
      : me.axis === "vertical" ? "PILOTO VERTICAL · ↑ ↓" : "PILOTO HORIZONTAL · ← →";
    $("readyStatus").textContent = me.ready ? "¡Estás listo!" : "Aún no has confirmado.";
    $("readyBtn").textContent = me.ready ? "Quitar listo" : "Estoy listo";
  }
  $("previewControllerBtn").classList.toggle("hidden",
    !(isHost && myId && role === "lobby" && data.phase === "lobby"));
  $("backToLobbyBtn").classList.toggle("hidden",
    !(isHost && hostLobbyPreview && role === "controller" && data.phase === "lobby"));
  $("readyBtn").classList.toggle("hidden", isHost && hostLobbyPreview);
  updatePracticePartnerControls();
}

function createRoom(mode) {
  $("createOptions").classList.add("hidden");
  const name = mode === "player" ? askName("Anfitrión") : null;
  if (mode === "player" && name === null) return;
  const gameMode = document.querySelector('input[name="gameMode"]:checked')?.value || "dual";
  socket.emit("room:create", { name, mode, gameMode }, res => {
    if (!res.ok) return toast("No se pudo crear la sala.");
    myId = res.hostId;
    room = res.code;
    isHost = true;
    myTeamId = res.teamId;
    myAxis = res.axis;
    showScreen(mode === "player" ? "lobby" : "display");
    if (mode === "viewer") renderDisplayLobby({ code: room, teams: [] });
  });
}
$("createBtn").onclick = () => {
  $("home-actions").classList.add("hidden");
  $("createOptions").classList.toggle("hidden");
};
$("createPlayerBtn").onclick = () => createRoom("player");
$("createViewerBtn").onclick = () => createRoom("viewer");
$("cancelCreate").onclick = () => {
  $("home-actions").classList.remove("hidden");
  $("createOptions").classList.add("hidden");
};
$("viewerStartBtn").onclick = () => socket.emit("game:start");
$("developerModeBtn").onclick = () => $("developerOptions").classList.toggle("hidden");
$("developerPlayerBtn").onclick = () => startDeveloperMode("player");
$("developerViewerBtn").onclick = () => startDeveloperMode("viewer");
function startDeveloperMode(mode) {
  if (mode === "player") prepareMobileGameView();
  socket.emit("developer:start", { mode }, res => {
    if (!res.ok) return toast(res.error || "No se pudo iniciar el modo developer.");
    room = res.code;
    myId = res.playerId || null;
    isHost = false;
    myTeamId = res.teamId || null;
    myAxis = res.axis || null;
    showScreen(mode === "player" ? "controller" : "display");
    if (mode === "player") showControllerPreview();
  });
}
$("showJoinBtn").onclick = () => {
  $("home-actions").classList.add("hidden");
  $("joinForm").classList.remove("hidden");
};
$("cancelJoin").onclick = () => {
  $("home-actions").classList.remove("hidden");
  $("joinForm").classList.add("hidden");
};
$("joinForm").onsubmit = e => {
  e.preventDefault();
  const name = $("joinName").value.trim() || "Piloto";
  const code = $("roomCode").value.trim().toUpperCase();
  socket.emit("room:join", { name, code }, res => {
    if (!res.ok) return toast(res.error);
    myId = res.playerId; room = res.code; myTeamId = res.teamId; myAxis = res.axis; isHost = false;
    $("joinForm").classList.add("hidden"); showScreen("controller");
    showControllerPreview();
  });
};
$("displayBtn").onclick = () => {
  const code = prompt("Introduce el código de la sala para mostrarla en esta pantalla:"); if (!code) return;
  socket.emit("display:watch", { code: code.trim().toUpperCase() }, res => {
    if (!res.ok) return toast(res.error || "No se encontró la sala.");
    room = res.code; showScreen("display");
  });
};
$("copyCode").onclick = async () => { try { await navigator.clipboard.writeText(room); toast("Código copiado."); } catch { toast("Código: " + room); } };
$("startBtn").onclick = () => {
  if (myId) {
    if (isMobileScreen()) $("controller").classList.add("mobile-landscape-required");
    prepareMobileGameView();
  }
  socket.emit("game:start");
};
$("previewControllerBtn").onclick = () => {
  hostLobbyPreview = true;
  showScreen("controller");
  showControllerPreview();
};
$("backToLobbyBtn").onclick = () => {
  if (practicePartnerJoined) socket.emit("practice:leave");
  practiceControls.reset();
  stopPracticePreview();
  hostLobbyPreview = false;
  $("playingController").classList.add("hidden");
  showScreen("lobby");
  $("previewControllerBtn").classList.toggle("hidden", !(isHost && myId && currentState?.phase === "lobby"));
  updatePracticePartnerControls();
};
$("practicePartnerBtn").onclick = () => {
  if (practicePartnerJoined) {
    practiceControls.reset();
    socket.emit("practice:leave");
    return;
  }
  practiceJoinPending = true;
  updatePracticePartnerControls();
  socket.emit("practice:join", response => {
    practiceJoinPending = false;
    if (!response?.ok) toast(response?.error || "No se pudo iniciar la prueba compartida.");
    updatePracticePartnerControls();
  });
};
$("readyBtn").onclick = () => {
  if (isMobileScreen()) $("controller").classList.add("mobile-landscape-required");
  prepareMobileGameView();
  socket.emit("player:ready");
};
$("newGameBtn").onclick = () => location.reload();

function showControllerPreview() {
  $("waitingController").classList.add("hidden");
  $("playingController").classList.remove("hidden");
  $("playingController").classList.remove("game-active");
  $("previewControllerBtn").classList.add("hidden");
  $("backToLobbyBtn").classList.toggle("hidden", !(isHost && hostLobbyPreview));
  $("readyBtn").classList.toggle("hidden", isHost && hostLobbyPreview);
  $("controllerCountdown").textContent = "01:30";
  practiceControls.configure(myAxis);
  startPracticePreview();
  updatePracticePartnerControls();
}

function showGameCountdown(remainingMs) {
  if (!Number.isFinite(remainingMs)) return;
  const endsAt = Date.now() + remainingMs;
  clearInterval(countdownInterval);
  const countdown = $("gameCountdown");
  countdown.classList.remove("hidden");
  const update = () => {
    const seconds = Math.ceil((endsAt - Date.now()) / 1000);
    countdown.textContent = seconds > 0 ? String(seconds) : "¡YA!";
  };
  update();
  countdownInterval = setInterval(update, 100);
}
function clearGameCountdown() {
  clearInterval(countdownInterval);
  countdownInterval = null;
  $("gameCountdown").classList.add("hidden");
}

socket.on("room:update", data => {
  updateRoom(data);
  if (role === "display" && data.phase === "lobby") renderDisplayLobby(data);
});
socket.on("practice:state", state => {
  const wasActive = practicePartnerActive;
  practicePartnerJoined = Boolean(state.joined);
  practicePartnerRequested = Boolean(state.partnerJoined);
  practicePartnerActive = Boolean(state.active);
  practicePartnerName = state.partnerName || null;
  if (practicePartnerActive) {
    practicePosition = { x: state.x, y: state.y };
    socket.emit("practice:input", practiceInput);
  } else if (wasActive) {
    practicePosition = { x: 240, y: 90 };
  }
  updatePracticePartnerControls();
});
socket.on("practice:position", position => {
  if (practicePartnerActive) practicePosition = { x: position.x, y: position.y };
});
socket.on("game:countdown", ({ remainingMs } = {}) => {
  if (role === "lobby" && isHost && myId) {
    prepareMobileGameView();
    showScreen("controller");
    showControllerPreview();
  } else if (role === "controller") {
    showControllerPreview();
  }
  showGameCountdown(remainingMs);
});
socket.on("game:collision", () => playSound("collision"));
socket.on("game:capture", () => playSound("captureClick"));
socket.on("game:ink", () => playSound("ink"));
socket.on("game:started", () => {
  hasStartedGame = true;
  backgroundMusic.start();
  clearGameCountdown();
  $("displayLobby").classList.add("hidden"); $("results").classList.add("hidden"); $("arenaWrap").classList.remove("hidden");
  if (role === "lobby" && isHost) showScreen("controller");
  if (role === "controller") {
    showControllerPreview();
    stopPracticePreview();
    $("playingController").classList.add("game-active");
    $("finishedController").classList.add("hidden");
    configureJoystick(); startInputLoop();
  }
  if (role === "display") { $("displayLobby").classList.add("hidden"); $("results").classList.add("hidden"); $("arenaWrap").classList.remove("hidden"); }
});
socket.on("game:state", state => {
  const teams = state.teams || [];
  const me = (state.teams || []).find(t => t.id === myTeamId);
  isCaptured = !!me && me.capturedUntil > Date.now();
  $("inkObscuration").classList.toggle("hidden",
    role !== "controller" || me?.id !== myTeamId || !(me?.slippingUntil > Date.now()));

  if (me) $("myScore").textContent = me.score;

  // Estado de captura del búho de este jugador
  const captured = me?.capturedUntil > Date.now();

  if (role === "display") {
    drawArena(state, "arena", () => playSound("capture"));
    $("timer").textContent = formatTime(state.timeLeft);
    renderScoreboard(teams, "scoreboard");
  }

  if (role === "controller") {
    drawArena(state, "playerArena", () => playSound("capture"));

    if (captured) {
      $("controllerCountdown").replaceChildren(
        captureIcon,
        document.createTextNode(` ¡CAPTURADO! ${Math.ceil((me.capturedUntil - Date.now()) / 1000)}s`)
      );
    } else {
      $("controllerCountdown").textContent = `¡A JUGAR! · ${formatTime(state.timeLeft)}`;
    }

    renderScoreboard(teams, "playerScoreboard");
  }

});
socket.on("game:finished", ({ ranking }) => {
  if (hasStartedGame) playSound("finish");
  hasStartedGame = false;
  backgroundMusic.stop();
  stopInputLoop();
  document.body.classList.remove("mobile-fullscreen-fallback", "mobile-game-fullscreen");
  mobileGameViewRequested = false;
  $("controller").classList.remove("mobile-landscape-required");
  if (fallbackFullscreenTarget) clearFallbackFullscreen();
  else if (document.fullscreenElement || document.webkitFullscreenElement) {
    const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
    if (exitFullscreen) {
      Promise.resolve(exitFullscreen.call(document)).catch(error => {
        console.error("Failed to exit fullscreen after the game:", error);
        toast("No se pudo salir de la pantalla completa.");
      });
    }
  }
  const winner = ranking[0];
  const rankingHtml = ranking.map(p => `<div class="rank-row"><span>${p.rank === 1 ? "🏆" : p.rank + ". "} ${escapeHtml(p.name)}<small class="rank-pilots">${(p.pilots || []).map(escapeHtml).join(" + ")}</small></span><span>${p.score} pts</span></div>`).join("");

  if (role === "display") {
    $("arenaWrap").classList.add("hidden"); $("displayLobby").classList.add("hidden"); $("results").classList.remove("hidden");
    $("winnerTitle").textContent = winner ? `${winner.name.toUpperCase()} · GRAN MAESTRO DEL TXAKOLI` : "¡GRAN FIESTA!";
    $("ranking").innerHTML = rankingHtml;
  } else if (role === "controller") {
    $("playingController").classList.add("hidden");
    $("finishedController").classList.remove("hidden");
    $("finishedWinner").textContent = winner ? `${winner.name.toUpperCase()} · GRAN MAESTRO DEL TXAKOLI` : "¡GRAN FIESTA!";
    $("finishedRanking").innerHTML = rankingHtml;
  }
});
socket.on("connect_error", () => toast("No se pudo conectar con el servidor."));
socket.on("room:error", msg => toast(msg));

function renderDisplayLobby(data) {
  $("displayLobby").classList.remove("hidden"); $("arenaWrap").classList.add("hidden"); $("results").classList.add("hidden");
  $("displayLobbyCode").textContent = data.code; $("displayUrl").textContent = location.host;
  const isIndividual = data.mode === "individual";
  $("displayModeHint").textContent = isIndividual
    ? "Hasta cuatro búhos · Una persona por equipo · ¡Control total del movimiento!"
    : "Hasta cuatro búhos · Dos pilotos por equipo · ¡Preparad los ejes!";
  $("displayPlayers").innerHTML = "";
  (data.teams || []).forEach(team => {
    const card = document.createElement("div");
    card.className = "display-player";
    card.style.setProperty("--team-color", team.color);
    card.innerHTML = `<span class="display-team-owl" aria-hidden="true">🦉</span><span class="display-team-name">${escapeHtml(team.name)}</span><span class="display-team-pilots">${isIndividual
      ? "🕹 " + escapeHtml(team.pilots?.individual?.name || "Plaza libre")
      : "↕ " + escapeHtml(team.pilots?.vertical?.name || "Libre") + " · ↔ " + escapeHtml(team.pilots?.horizontal?.name || "Libre")}</span>`;
    $("displayPlayers").appendChild(card);
  });
}
function startInputLoop() {
  stopInputLoop();
  inputTimer = setInterval(() => {
    if (isCaptured) {
      socket.emit("player:input", { x: 0, y: 0 });
      return;
    }

    socket.emit("player:input", input);
  }, 50);
}
function stopInputLoop() { if (inputTimer) clearInterval(inputTimer); inputTimer = null; input = { x: 0, y: 0 }; controls.reset(); }

function drawPracticeArena() {
  const canvas = $("practiceArena");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#f1f5df";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#dce6c7";
  ctx.lineWidth = 1;
  for (let x = 24; x < width; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 24; y < height; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, width - 6, height - 6);

  ctx.beginPath();
  ctx.ellipse(practicePosition.x, practicePosition.y + 17, 23, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#26331c33";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(practicePosition.x, practicePosition.y, 26, 0, Math.PI * 2);
  ctx.fillStyle = practiceTeamColor;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#fff";
  ctx.stroke();
  ctx.font = "32px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("🦉", practicePosition.x, practicePosition.y + 1);
}

function stopPracticePreview() {
  if (practiceFrame !== null) cancelAnimationFrame(practiceFrame);
  practiceFrame = null;
  practiceLastFrame = 0;
  practiceInput = { x: 0, y: 0 };
}

function startPracticePreview() {
  stopPracticePreview();
  practicePosition = { x: 240, y: 90 };
  const animate = timestamp => {
    if (role !== "controller" || hasStartedGame || $("playingController").classList.contains("game-active")) {
      practiceFrame = null;
      return;
    }

    if (practiceLastFrame && !practicePartnerActive) {
      const elapsed = Math.min((timestamp - practiceLastFrame) / 1000, 0.05);
      practicePosition.x = Math.max(34, Math.min(446, practicePosition.x + practiceInput.x * 190 * elapsed));
      practicePosition.y = Math.max(34, Math.min(146, practicePosition.y + practiceInput.y * 190 * elapsed));
    }
    practiceLastFrame = timestamp;
    drawPracticeArena();
    practiceFrame = requestAnimationFrame(animate);
  };
  practiceFrame = requestAnimationFrame(animate);
}

const controls = createJoystick({
  onChange: value => { input = value; },
  joystickElementId: "gameJoystick",
  stickElementId: "gameStick"
});
const practiceControls = createJoystick({
  onChange: value => {
    practiceInput = value;
    if (practicePartnerActive) socket.emit("practice:input", value);
  },
  joystickElementId: "practiceJoystick",
  stickElementId: "practiceStick",
  instructionElementId: "practiceJoystickInstruction"
});
function configureJoystick() {
  controls.configure(myAxis);
  practiceControls.configure(myAxis);
  scheduleMobileArenaOverlayAlignment();
}
