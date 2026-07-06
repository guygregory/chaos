// Chaos 2026 - HUD: banners, message line, flash messages, balance meter,
// stat card and the action bar.
import { PLAYER_COLORS } from "../render/models/factory.js";
import { creatureDef } from "../core/state.js";

const el = (id) => document.getElementById(id);
const cssColor = (i) => "#" + PLAYER_COLORS[i ?? 7].toString(16).padStart(6, "0");

export function createHud() {
  const banner = el("banner");
  const message = el("message");
  const flash = el("flash");
  const balanceMeter = el("balance-meter");
  const needle = el("balance-needle");
  const turnEl = el("turn-indicator");
  const statCard = el("stat-card");
  const actionBar = el("action-bar");

  let flashTimer = null;

  return {
    showGameHud() {
      balanceMeter.classList.remove("hidden");
      turnEl.classList.remove("hidden");
    },
    hideGameHud() {
      for (const e of [banner, balanceMeter, turnEl, statCard, actionBar])
        e.classList.add("hidden");
      message.textContent = "";
    },

    banner(text, colorIndex = null) {
      if (!text) {
        banner.classList.add("hidden");
        return;
      }
      banner.textContent = text;
      banner.style.color = colorIndex !== null ? cssColor(colorIndex) : "var(--gold)";
      banner.classList.remove("hidden");
    },

    message(text) {
      message.textContent = text ?? "";
    },

    // showing a flash message holds the game briefly (matches original pacing)
    flash(text, kind = "info", ms = 1100) {
      return new Promise((resolve) => {
        clearTimeout(flashTimer);
        flash.textContent = text;
        flash.className = kind; // resets hidden
        flashTimer = setTimeout(() => {
          flash.classList.add("hidden");
          resolve();
        }, ms);
      });
    },

    balance(v) {
      // v: + law, - chaos; map to 0..100% (law left)
      const pct = 50 - Math.max(-24, Math.min(24, v)) * 2;
      needle.style.left = pct + "%";
    },

    turn(t, limit) {
      turnEl.textContent = `TURN ${t} / ${limit}`;
    },

    // Stat card for a hovered/selected piece. Never reveals illusions.
    statCard(piece, game) {
      if (!piece) {
        statCard.classList.add("hidden");
        return;
      }
      const s = game.stats(piece);
      const name = piece.isWizard ? piece.player.name : creatureDef(piece.type).name;
      const tags = [];
      if (piece.isWizard) tags.push("WIZARD");
      if (!piece.isWizard && game.isFlying(piece)) tags.push("FLYING");
      if (game.isUndeadPiece(piece)) tags.push("UNDEAD");
      if (piece.rider?.isWizard) tags.push("CARRIES " + piece.rider.player.name);
      const owner = piece.isWizard ? piece.player : game.players[piece.owner];
      statCard.innerHTML = `
        <h3 style="color:${cssColor(owner?.color)}">${name}</h3>
        <div>${tags.map((t) => `<span class="tag">${t}</span>`).join("")}</div>
        <table>
          <tr><td>COMBAT</td><td>${s.com}</td></tr>
          <tr><td>RANGED COMBAT</td><td>${s.rcm}${s.rng ? " (RANGE " + s.rng + ")" : ""}</td></tr>
          <tr><td>DEFENCE</td><td>${s.def}</td></tr>
          <tr><td>MOVEMENT</td><td>${s.mov}</td></tr>
          <tr><td>MANOEUVRE</td><td>${s.mnv === Infinity ? "-" : s.mnv}</td></tr>
          <tr><td>MAGIC RESISTANCE</td><td>${s.res}</td></tr>
        </table>`;
      statCard.classList.remove("hidden");
    },

    // Action bar: [{label, value, kind}] -> resolves with chosen value.
    // Buttons persist until actions(null).
    actions(buttons, onChoose) {
      actionBar.innerHTML = "";
      if (!buttons || !buttons.length) {
        actionBar.classList.add("hidden");
        return;
      }
      for (const b of buttons) {
        const btn = document.createElement("button");
        btn.className = "chaos-btn" + (b.kind ? " " + b.kind : "");
        btn.textContent = b.label;
        btn.onclick = () => onChoose(b.value);
        actionBar.appendChild(btn);
      }
      actionBar.classList.remove("hidden");
    },

    playerColor: cssColor,
  };
}
