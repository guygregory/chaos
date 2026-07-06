// Chaos 2026 - full-screen panels: title, player setup, end screen, dialogs.
import { Player, generateWizardStats, dealSpells } from "../core/state.js";
import { WIZARDS } from "../data/wizards.js";
import { PLAYER_COLORS } from "../render/models/factory.js";
import { playSfx, unlockAudio } from "../audio/sfx.js";

const overlay = () => document.getElementById("overlay");
const cssColor = (i) => "#" + PLAYER_COLORS[i].toString(16).padStart(6, "0");

function show(html) {
  const o = overlay();
  o.innerHTML = html;
  o.classList.remove("hidden");
  return o;
}
export function hideOverlay() {
  overlay().classList.add("hidden");
  overlay().innerHTML = "";
}

// ------------------------------------------------------------------ title
export function titleScreen() {
  return new Promise((resolve) => {
    const o = show(`
      <div class="panel">
        <h1>CHAOS</h1>
        <div class="subtitle">THE BATTLE OF WIZARDS &mdash; 2026</div>
        <p style="opacity:0.65;font-size:13px;line-height:1.8;margin-bottom:24px">
          The arena awaits. Duel with rival sorcerers, summon beasts real and
          illusory, and bend the balance of Law and Chaos to your will.<br>
          <span style="opacity:0.7">After Julian Gollop's 1985 original.</span>
        </p>
        <div class="row">
          <button class="chaos-btn primary" id="btn-start">ENTER THE ARENA</button>
        </div>
        <p style="opacity:0.45;font-size:11px;margin-top:20px;line-height:1.7">
          LEFT CLICK select &nbsp;&bull;&nbsp; RIGHT DRAG rotate &nbsp;&bull;&nbsp;
          WHEEL zoom &nbsp;&bull;&nbsp; MIDDLE DRAG pan &nbsp;&bull;&nbsp; ESC cancel
        </p>
      </div>`);
    o.querySelector("#btn-start").onclick = () => {
      unlockAudio();
      playSfx("ui-select");
      hideOverlay();
      resolve();
    };
  });
}

// ------------------------------------------------------------------ setup
export function setupPlayers() {
  return new Promise((resolve) => {
    let count = 2;

    const render = () => {
      const rows = [];
      for (let i = 0; i < count; i++) {
        rows.push(`
          <div class="player-num">${i + 1}</div>
          <input type="text" id="name-${i}" maxlength="12" placeholder="${WIZARDS[i].name}">
          <select id="type-${i}">
            <option value="human"${i === 0 ? " selected" : ""}>HUMAN</option>
            <option value="ai"${i > 0 ? " selected" : ""}>COMPUTER</option>
          </select>
          <select id="level-${i}">
            ${[1, 2, 3, 4, 5, 6, 7, 8].map((l) =>
              `<option value="${l}"${l === 4 ? " selected" : ""}>LEVEL ${l}</option>`).join("")}
          </select>
          <select id="color-${i}">
            ${PLAYER_COLORS.map((c, ci) =>
              `<option value="${ci}"${ci === i ? " selected" : ""} style="color:${cssColor(ci)}">&#9632; ${["RED", "BLUE", "GREEN", "YELLOW", "MAGENTA", "CYAN", "ORANGE", "WHITE"][ci]}</option>`).join("")}
          </select>`);
      }
      const o = show(`
        <div class="panel">
          <h2>SUMMON THE WIZARDS</h2>
          <div class="row">
            <label style="align-self:center;font-size:13px;letter-spacing:2px">HOW MANY WIZARDS?</label>
            <select id="count">${[2, 3, 4, 5, 6, 7, 8].map((n) =>
              `<option${n === count ? " selected" : ""}>${n}</option>`).join("")}</select>
          </div>
          <div class="setup-grid">
            <div class="head">#</div><div class="head">NAME</div>
            <div class="head">CONTROL</div><div class="head">AI LEVEL</div><div class="head">COLOUR</div>
            ${rows.join("")}
          </div>
          <div class="row">
            <button class="chaos-btn primary" id="btn-begin">LET BATTLE COMMENCE</button>
          </div>
        </div>`);

      o.querySelector("#count").onchange = (e) => {
        count = parseInt(e.target.value, 10);
        playSfx("ui-click");
        render();
      };
      for (let i = 0; i < count; i++) {
        const typeSel = o.querySelector(`#type-${i}`);
        const levelSel = o.querySelector(`#level-${i}`);
        const sync = () => { levelSel.disabled = typeSel.value === "human"; };
        typeSel.onchange = sync;
        sync();
      }

      o.querySelector("#btn-begin").onclick = () => {
        playSfx("ui-select");
        const players = [];
        for (let i = 0; i < count; i++) {
          const p = new Player(i);
          p.computer = o.querySelector(`#type-${i}`).value === "ai";
          p.level = p.computer ? parseInt(o.querySelector(`#level-${i}`).value, 10) : 0;
          const typed = o.querySelector(`#name-${i}`).value.trim().toUpperCase();
          p.name = typed || WIZARDS[i].name + (p.computer ? ` (${p.level})` : "");
          p.charIndex = i;
          p.color = parseInt(o.querySelector(`#color-${i}`).value, 10);
          generateWizardStats(p, p.level);
          dealSpells(p);
          players.push(p);
        }
        hideOverlay();
        resolve(players);
      };
    };
    render();
  });
}

// -------------------------------------------------------------- end screen
export function endScreen(winner) {
  return new Promise((resolve) => {
    const body = winner
      ? `<h2>THE CONTEST IS WON BY</h2>
         <div class="winner-name" style="color:${cssColor(winner.color)}">${winner.name}</div>`
      : `<h2>THE CONTEST IS DRAWN</h2>
         <p style="opacity:0.6;margin:16px 0">No wizard proved supreme.</p>`;
    const o = show(`
      <div class="panel">
        ${body}
        <div class="row">
          <button class="chaos-btn primary" id="btn-again">PLAY AGAIN</button>
        </div>
      </div>`);
    o.querySelector("#btn-again").onclick = () => {
      playSfx("ui-select");
      hideOverlay();
      resolve();
    };
  });
}

// ------------------------------------------------------------------ dialog
// Small centred question with buttons; resolves with the chosen value.
export function dialog(question, options) {
  return new Promise((resolve) => {
    const d = document.createElement("div");
    d.id = "dialog";
    d.innerHTML = `<p>${question}</p>
      <div class="row">${options.map((opt, i) =>
        `<button class="chaos-btn ${opt.kind ?? ""}" data-i="${i}">${opt.label}</button>`).join("")}
      </div>`;
    document.body.appendChild(d);
    d.querySelectorAll("button").forEach((b) => {
      b.onclick = () => {
        playSfx("ui-click");
        document.body.removeChild(d);
        resolve(options[parseInt(b.dataset.i, 10)].value);
      };
    });
  });
}
