const canvases = {};
const $ = id => document.getElementById(id);
const captureAnimations = new WeakMap();
const trapAnimations = new WeakMap();
const miguelAnimations = new WeakMap();
const itemImages = new Map();

function getItemImage(src) {
  let image = itemImages.get(src);
  if (!image) {
    image = new Image();
    image.addEventListener("error", () => console.error(`Failed to load item icon: ${src}`), { once: true });
    image.src = src;
    itemImages.set(src, image);
  }
  return image;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}
export function renderScoreboard(teams, target) {
  $(target).innerHTML = teams.map(t => `<span class="score-chip"><b style="color:${t.color}">●</b> ${escapeHtml(t.name)} ${t.score}</span>`).join("");
}
export function formatTime(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return `00:${String(s).padStart(2, "0")}`; }
function updateCaptureAnimations(canvas, teams, onAnimationEnd) {
  let entry = captureAnimations.get(canvas);
  if (!entry) {
    const layer = document.createElement("div");
    layer.className = "captured-animation-layer";
    canvas.parentElement.appendChild(layer);
    entry = { layer, images: new Map() };
    captureAnimations.set(canvas, entry);
  }

  const activeTeams = teams.filter(team => team.capturedUntil > Date.now());
  const activeIds = new Set(activeTeams.map(team => team.id));
  for (const [teamId, image] of entry.images) {
    if (!activeIds.has(teamId)) {
      image.remove();
      entry.images.delete(teamId);
      onAnimationEnd?.();
    }
  }

  const canvasRect = canvas.getBoundingClientRect();
  const layerRect = entry.layer.getBoundingClientRect();
  const style = window.getComputedStyle(canvas);
  const borderLeft = parseFloat(style.borderLeftWidth) || 0;
  const borderTop = parseFloat(style.borderTopWidth) || 0;
  const scaleX = (canvasRect.width - borderLeft - (parseFloat(style.borderRightWidth) || 0)) / canvas.width;
  const scaleY = (canvasRect.height - borderTop - (parseFloat(style.borderBottomWidth) || 0)) / canvas.height;

  for (const team of activeTeams) {
    let image = entry.images.get(team.id);
    if (!image) {
      image = document.createElement("img");
      image.src = "/assets/icons/pokeball_captured.gif";
      image.alt = "";
      image.className = "captured-animation";
      entry.layer.appendChild(image);
      entry.images.set(team.id, image);
    }

    image.style.left = `${canvasRect.left - layerRect.left + borderLeft + team.x * scaleX}px`;
    image.style.top = `${canvasRect.top - layerRect.top + borderTop + team.y * scaleY}px`;
    image.style.width = `${64 * scaleX}px`;
    image.style.height = `${64 * scaleY}px`;
  }
}

function updateTrapAnimations(canvas, traps) {
  let entry = trapAnimations.get(canvas);
  if (!entry) {
    const layer = document.createElement("div");
    layer.className = "trap-animation-layer";
    canvas.parentElement.appendChild(layer);
    entry = { layer, images: new Map() };
    trapAnimations.set(canvas, entry);
  }

  const now = Date.now();
  const activeTraps = (traps || []).filter(trap =>
    trap.expiresAt > now
  );
  const activeIds = new Set(activeTraps.map(trap => trap.id));
  for (const [trapId, image] of entry.images) {
    if (!activeIds.has(trapId)) {
      image.remove();
      entry.images.delete(trapId);
    }
  }

  const canvasRect = canvas.getBoundingClientRect();
  const layerRect = entry.layer.getBoundingClientRect();
  const style = window.getComputedStyle(canvas);
  const borderLeft = parseFloat(style.borderLeftWidth) || 0;
  const borderTop = parseFloat(style.borderTopWidth) || 0;
  const scaleX = (canvasRect.width - borderLeft - (parseFloat(style.borderRightWidth) || 0)) / canvas.width;
  const scaleY = (canvasRect.height - borderTop - (parseFloat(style.borderBottomWidth) || 0)) / canvas.height;

  for (const trap of activeTraps) {
    const isWarning = trap.phase === "warning" || (trap.activeAt && now < trap.activeAt);
    const src = isWarning ? "/assets/icons/blooper.gif" : "/assets/icons/tinta.png";
    let image = entry.images.get(trap.id);
    if (!image) {
      image = document.createElement("img");
      image.alt = "";
      image.className = "trap-animation";
      entry.layer.appendChild(image);
      entry.images.set(trap.id, image);
    }
    if (image.dataset.icon !== src) {
      image.src = src;
      image.dataset.icon = src;
    }

    const size = isWarning ? 58 : 48;
    image.style.left = `${canvasRect.left - layerRect.left + borderLeft + trap.x * scaleX}px`;
    image.style.top = `${canvasRect.top - layerRect.top + borderTop + trap.y * scaleY}px`;
    image.style.width = `${size * scaleX}px`;
    image.style.height = `${size * scaleY}px`;
  }
}

function updateMiguelAnimations(canvas, items) {
  let entry = miguelAnimations.get(canvas);
  if (!entry) {
    const layer = document.createElement("div");
    layer.className = "miguel-animation-layer";
    canvas.parentElement.appendChild(layer);
    entry = { layer, images: new Map() };
    miguelAnimations.set(canvas, entry);
  }

  const now = Date.now();
  const activeItems = (items || []).filter(item =>
    item.type === "miguel" && (!Number.isFinite(item.expiresAt) || item.expiresAt > now)
  );
  const activeIds = new Set(activeItems.map(item => item.id));
  for (const [itemId, image] of entry.images) {
    if (!activeIds.has(itemId)) {
      image.remove();
      entry.images.delete(itemId);
    }
  }

  const canvasRect = canvas.getBoundingClientRect();
  const layerRect = entry.layer.getBoundingClientRect();
  const style = window.getComputedStyle(canvas);
  const borderLeft = parseFloat(style.borderLeftWidth) || 0;
  const borderTop = parseFloat(style.borderTopWidth) || 0;
  const scaleX = (canvasRect.width - borderLeft - (parseFloat(style.borderRightWidth) || 0)) / canvas.width;
  const scaleY = (canvasRect.height - borderTop - (parseFloat(style.borderBottomWidth) || 0)) / canvas.height;

  for (const item of activeItems) {
    let image = entry.images.get(item.id);
    if (!image) {
      image = document.createElement("img");
      image.alt = "";
      image.className = "miguel-animation";
      entry.layer.appendChild(image);
      entry.images.set(item.id, image);
    }
    if (image.dataset.icon !== item.icon) {
      image.src = item.icon;
      image.dataset.icon = item.icon;
    }

    image.style.setProperty("--rotation", `${Number.isFinite(item.rotation) ? item.rotation : 0}deg`);
    image.style.left = `${canvasRect.left - layerRect.left + borderLeft + item.x * scaleX}px`;
    image.style.top = `${canvasRect.top - layerRect.top + borderTop + item.y * scaleY}px`;
    image.style.width = `${34 * scaleX}px`;
    image.style.height = `${34 * scaleY}px`;
    image.style.opacity = Number.isFinite(item.blinkAt) && now >= item.blinkAt &&
      Math.floor(now / 150) % 2 === 0 ? "0.2" : "1";
  }
}

function drawPlayArea(ctx, playArea, width, height) {
  if (!playArea) return;
  const right = playArea.x + playArea.w;
  const bottom = playArea.y + playArea.h;
  ctx.save();
  ctx.fillStyle = "rgba(20, 28, 22, 0.38)";
  ctx.fillRect(0, 0, width, playArea.y);
  ctx.fillRect(0, bottom, width, height - bottom);
  ctx.fillRect(0, playArea.y, playArea.x, playArea.h);
  ctx.fillRect(right, playArea.y, width - right, playArea.h);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
  ctx.lineWidth = 4;
  ctx.strokeRect(playArea.x, playArea.y, playArea.w, playArea.h);
  ctx.restore();
}

export function drawArena(state, canvasId, onCaptureAnimationEnd) {
  let entry = canvases[canvasId];
  if (!entry) { const canvas = $(canvasId); if (!canvas) return; entry = canvases[canvasId] = { canvas, ctx: canvas.getContext("2d") }; }
  const { canvas, ctx } = entry, w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  drawPlayArea(ctx, state.playArea, w, h);
  updateTrapAnimations(canvas, state.traps || []);
  updateMiguelAnimations(canvas, state.items || []);
  for (const item of state.items || []) {
    if (Number.isFinite(item.expiresAt) && item.expiresAt <= Date.now()) continue;
    ctx.globalAlpha = Number.isFinite(item.blinkAt) && Date.now() >= item.blinkAt &&
      Math.floor(Date.now() / 150) % 2 === 0 ? 0.2 : 1;
    const isMiguel = item.type === "miguel";
    if (isMiguel) {
      ctx.beginPath(); ctx.arc(item.x, item.y, 24, 0, Math.PI * 2);
      ctx.fillStyle = item.color; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = "#f6c945"; ctx.stroke();
      ctx.globalAlpha = 1;
      continue;
    }
    const originX = item.x;
    const originY = item.y;
    ctx.beginPath(); ctx.arc(originX, originY, 24, 0, Math.PI * 2); ctx.fillStyle = item.color; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.stroke();
    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate((Number.isFinite(item.rotation) ? item.rotation : 0) * Math.PI / 180);
    if (item.icon) {
      const image = getItemImage(item.icon);
      if (image.complete && image.naturalWidth > 0) {
        ctx.drawImage(image, -17, -17, 34, 34);
      }
    } else {
      ctx.fillStyle = "#fff"; ctx.font = "bold 22px Nunito"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(item.label, 0, 1);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  for (const team of state.teams || []) {
    ctx.beginPath(); ctx.ellipse(team.x, team.y + 20, 29, 10, 0, 0, Math.PI * 2); ctx.fillStyle = "#26331c33"; ctx.fill();
    ctx.beginPath(); ctx.arc(team.x, team.y, 32, 0, Math.PI * 2); ctx.fillStyle = team.color; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = "#fff"; ctx.stroke();
    if (!team.capturedUntil || team.capturedUntil <= Date.now()) {
      ctx.font = "38px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("🦉", team.x, team.y + 1);
    }
    if (team.slippingUntil > Date.now()) {
      const ink = getItemImage("/assets/icons/tinta.png");
      if (ink.complete && ink.naturalWidth > 0) {
        ctx.drawImage(ink, team.x - 19, team.y - 19, 38, 38);
      }
    }
  }
  // Pokéballs fall toward a soft shadow marking the impact point.
  for (const ball of state.pokeballs || []) {
    if (ball.phase !== "warning") continue;
    const progress = Math.max(0, Math.min(1, ball.warningProgress || 0));
    const fallProgress = progress * progress;
    const fallHeight = Math.min(90, Math.max(0, ball.y - 18));
    const height = fallHeight * (1 - fallProgress);
    const x = ball.x + Math.sin(progress * Math.PI * 2) * 8 * (1 - progress);
    const y = ball.y - height;
    const shadowScale = 0.65 + progress * 0.35;

    ctx.save();
    ctx.translate(ball.x, ball.y + 13);
    ctx.scale(shadowScale, 0.25 + progress * 0.1);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 27);
    shadow.addColorStop(0, `rgba(25, 28, 31, ${0.14 + progress * 0.12})`);
    shadow.addColorStop(0.65, `rgba(25, 28, 31, ${0.08 + progress * 0.08})`);
    shadow.addColorStop(1, "rgba(25, 28, 31, 0)");
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.fillStyle = shadow;
    ctx.fill();
    ctx.restore();

    const image = getItemImage("/assets/icons/pokeball.png");
    if (image.complete && image.naturalWidth > 0) {
      const size = 25 + progress * 15;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(progress * Math.PI * 2) * 0.12);
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }
  updateCaptureAnimations(canvas, state.teams || [], onCaptureAnimationEnd);
  // Anillo y destello breves para visualizar el impacto sincronizado.
  for (const hit of state.collisions || []) {
    const age = Date.now() - hit.at;
    if (age >= 0 && age < 520) {
      const progress = age / 520;
      const radius = 22 + progress * 60;
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${1 - progress})`;
      ctx.lineWidth = 8 * (1 - progress) + 1;
      ctx.stroke();
      ctx.font = "bold 34px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("💥", hit.x, hit.y - 34 - progress * 15);
    }
  }
}
