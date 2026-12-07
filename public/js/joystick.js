export function createJoystick({
  onChange,
  joystickElementId = "joystick",
  stickElementId = "stick",
  instructionElementId = "joystickInstruction"
} = {}) {
  const joystick = document.getElementById(joystickElementId);
  const stick = document.getElementById(stickElementId);
  const axisGuide = joystick?.querySelector(".axis-guide");
  const instruction = document.getElementById(instructionElementId);
  let axis = "vertical";
  let pointerId = null;

  function send(x, y) {
    if (axis === "vertical") x = 0;
    else if (axis === "horizontal") y = 0;
    onChange?.({ x, y });
  }

  function reset() {
    pointerId = null;
    joystick?.classList.remove("is-active");
    if (stick) stick.style.transform = "translate(0px,0px)";
    send(0, 0);
  }

  function configure(nextAxis) {
    axis = ["horizontal", "both"].includes(nextAxis) ? nextAxis : "vertical";
    joystick?.classList.toggle("axis-vertical", axis === "vertical");
    joystick?.classList.toggle("axis-horizontal", axis === "horizontal");
    joystick?.classList.toggle("axis-both", axis === "both");
    if (axisGuide) axisGuide.textContent = axis === "both" ? "↕↔" : axis === "vertical" ? "↕" : "↔";
    if (instruction) instruction.textContent = axis === "both"
      ? "TÚ CONTROLAS TODO EL MOVIMIENTO"
      : axis === "vertical" ? "TÚ CONTROLAS ARRIBA Y ABAJO" : "TÚ CONTROLAS IZQUIERDA Y DERECHA";
    reset();
  }

  function move(event) {
    if (!joystick || !stick) return;
    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const max = Math.max(1, (axis === "both" ? Math.min(rect.width, rect.height) : axis === "vertical" ? rect.height : rect.width) * .28);
    if (axis === "vertical") {
      dx = 0; dy = Math.max(-max, Math.min(max, dy));
    } else if (axis === "horizontal") {
      dy = 0; dx = Math.max(-max, Math.min(max, dx));
    } else {
      const distance = Math.hypot(dx, dy);
      if (distance > max) {
        dx *= max / distance;
        dy *= max / distance;
      }
    }
    stick.style.transform = `translate(${dx}px,${dy}px)`;
    send(dx / max, dy / max);
  }

  if (joystick) {
    joystick.addEventListener("pointerdown", event => {
      if (pointerId !== null || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      pointerId = event.pointerId;
      joystick.classList.add("is-active");
      joystick.setPointerCapture(pointerId);
      move(event);
    });
    joystick.addEventListener("pointermove", event => {
      if (event.pointerId === pointerId) {
        event.preventDefault();
        move(event);
      }
    });
    joystick.addEventListener("pointerup", event => {
      if (event.pointerId === pointerId) reset();
    });
    joystick.addEventListener("pointercancel", event => {
      if (event.pointerId === pointerId) reset();
    });
    joystick.addEventListener("lostpointercapture", event => {
      if (event.pointerId === pointerId) reset();
    });
  }

  return { configure, reset };
}
