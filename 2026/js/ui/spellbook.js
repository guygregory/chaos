// Chaos 2026 - spellbook overlay: browse the hand, inspect spell details,
// choose one to cast (or continue without casting).
import { CATEGORY, describeRange } from "../core/spells.js";
import { creatureDef } from "../core/state.js";
import { playSfx } from "../audio/sfx.js";

const overlay = () => document.getElementById("overlay");

const chanceClass = (c) => (c >= 7 ? "chance-hi" : c >= 4 ? "chance-mid" : "chance-lo");
const alignGlyph = (a) =>
  a > 0 ? `<span class="align-law">${"^".repeat(a)}</span>` :
  a < 0 ? `<span class="align-chaos">${"*".repeat(-a)}</span>` : "";

function detailHtml(game, player, entry) {
  if (!entry) return `<div class="spell-detail"><p style="opacity:0.5">Select a spell to inspect it.</p></div>`;
  const spell = entry.spell;
  const chance = game.adjustedChance(player, spell);
  const align = spell.align === 0 ? "NEUTRAL"
    : spell.align > 0 ? `LAW ${alignGlyph(spell.align)}` : `CHAOS ${alignGlyph(spell.align)}`;
  let stats = "";
  if (CATEGORY(spell.index) === "summon") {
    const d = creatureDef(spell.index);
    stats = `<table>
      <tr><td>COMBAT</td><td>${d.com}</td></tr>
      <tr><td>RANGED COMBAT</td><td>${d.rcm}${d.rng ? " (RANGE " + d.rng + ")" : ""}</td></tr>
      <tr><td>DEFENCE</td><td>${d.def}</td></tr>
      <tr><td>MOVEMENT</td><td>${d.mov}${d.flying ? " FLYING" : ""}</td></tr>
      <tr><td>MANOEUVRE</td><td>${d.mnv}</td></tr>
      <tr><td>MAGIC RESISTANCE</td><td>${d.res}</td></tr>
    </table>`;
  }
  return `<div class="spell-detail">
    <h3>${spell.name}</h3>
    <span class="${chanceClass(chance)}">CASTING CHANCE ${(chance + 1) * 10}%</span>
    &nbsp;&bull;&nbsp; RANGE ${describeRange(spell)} &nbsp;&bull;&nbsp; ${align}
    ${stats}
  </div>`;
}

// Resolves with the chosen hand entry, or null to continue without casting.
export function openSpellbook(game, player) {
  return new Promise((resolve) => {
    let selected = -1;

    const render = () => {
      const items = player.hand.map((entry, i) => {
        const chance = game.adjustedChance(player, entry.spell);
        return `<div class="spell-item${i === selected ? " selected" : ""}" data-i="${i}">
          <span>${entry.spell.name} ${alignGlyph(entry.spell.align)}</span>
          <span class="chance ${chanceClass(chance)}">${(chance + 1) * 10}%</span>
        </div>`;
      }).join("");

      const o = overlay();
      o.innerHTML = `
        <div class="panel" style="min-width:640px">
          <h2 style="color:${"#" + [0xff4d4d, 0x4d8aff, 0x53d769, 0xffd24a, 0xd96bff, 0x4adcd2, 0xff9040, 0xf0ead8][player.color].toString(16).padStart(6, "0")}">${player.name}'S SPELLS</h2>
          <div class="spell-list">${items}</div>
          ${detailHtml(game, player, player.hand[selected])}
          <div class="row">
            <button class="chaos-btn primary" id="btn-cast" ${selected < 0 ? "disabled" : ""}>CAST SPELL</button>
            <button class="chaos-btn" id="btn-skip">CONTINUE WITHOUT CASTING</button>
          </div>
        </div>`;
      o.classList.remove("hidden");

      o.querySelectorAll(".spell-item").forEach((el) => {
        el.onclick = () => {
          playSfx("ui-click");
          selected = parseInt(el.dataset.i, 10);
          render();
        };
      });
      o.querySelector("#btn-cast").onclick = () => {
        if (selected < 0) return;
        playSfx("ui-select");
        o.classList.add("hidden");
        o.innerHTML = "";
        resolve(player.hand[selected]);
      };
      o.querySelector("#btn-skip").onclick = () => {
        playSfx("ui-back");
        o.classList.add("hidden");
        o.innerHTML = "";
        resolve(null);
      };
    };
    render();
  });
}
