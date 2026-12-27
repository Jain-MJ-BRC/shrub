/* Shrub Landing Page — Interactive R744 Preview & Utilities */
(() => {
  "use strict";

  // Paste your live GitHub repo or Google Colab URL here to automatically
  // surface an "Open CoolProp Repo ↗" button inside the Thermodynamic Model section.
  const CONFIG = {
    EXTERNAL_MODEL_URL: "",
    CONTACT_EMAIL: "mishkaj76@gmail.com",
    COOLPROP_SCRIPT_FILENAME: "shrub_r744_model.py",
  };

  // Exact Python/CoolProp script matching shrub_r744_model.py
  const COOLPROP_SCRIPT = `"""
Shrub — Closed-Loop Transcritical R744 (CO2) Thermodynamic Cycle Model
Steady-state 1 kW compute reference model using CoolProp (Span-Wagner EOS).
Install: pip install CoolProp | Run: python shrub_r744_model.py
"""
from CoolProp.CoolProp import PropsSI

FLUID = "CO2"
Q_SERVER_W = 1000.0        # Server rack heat load [W]
P_LOW_BAR = 55.0           # Evaporator pressure [bar] (T_sat ≈ 18.2°C)
P_HIGH_BAR = 115.0         # Supercritical gas cooler pressure [bar]
SUPERHEAT_K = 5.0          # Compressor suction superheat [K]
ETA_IS = 0.72              # Compressor isentropic efficiency [-]
T_WATER_IN_C = 40.0        # Municipal / greenhouse return water [°C]
HX_APPROACH_K = 5.0        # Gas-cooler pinch approach [K]
DAC_HEAT_SHARE_W = 220.0   # Optional Phase 2 DAC thermal draw [W]

def run_cycle(p_high_bar=P_HIGH_BAR, t_water_in_c=T_WATER_IN_C, dac_heat_w=0.0):
    p_low, p_high = P_LOW_BAR * 1e5, p_high_bar * 1e5

    # State 1: Superheated vapor leaving cold plate
    t_sat_low = PropsSI("T", "P", p_low, "Q", 1, FLUID)
    t1 = t_sat_low + SUPERHEAT_K
    h1 = PropsSI("H", "P", p_low, "T", t1, FLUID)
    s1 = PropsSI("S", "P", p_low, "T", t1, FLUID)
    assert t1 > t_sat_low, "Compressor inlet must be superheated vapor."

    # State 2: Supercritical discharge after compression
    h2s = PropsSI("H", "P", p_high, "S", s1, FLUID)
    h2 = h1 + (h2s - h1) / ETA_IS
    t2 = PropsSI("T", "P", p_high, "H", h2, FLUID)

    # State 3: Gas cooler exit (gliding temperature match to water loop)
    t3 = (t_water_in_c + 273.15) + HX_APPROACH_K
    h3 = PropsSI("H", "P", p_high, "T", t3, FLUID)

    # State 4: Isenthalpic expansion into two-phase cold-plate feed
    h4 = h3
    t4 = PropsSI("T", "P", p_low, "H", h4, FLUID)
    x4 = PropsSI("Q", "P", p_low, "H", h4, FLUID)

    q_in = h1 - h4
    m_dot = Q_SERVER_W / q_in
    w_comp = m_dot * (h2 - h1)
    q_total = m_dot * (h2 - h3)
    cop_h = q_total / w_comp
    return {
        "m_dot_g_s": m_dot * 1000.0,
        "w_comp_w": w_comp,
        "q_total_w": q_total,
        "q_city_w": max(0.0, q_total - dac_heat_w),
        "cop_h": cop_h,
        "t2_c": t2 - 273.15,
        "x4": x4,
        "p_opt_bar": 2.6 * (t3 - 273.15) + 7.5,
    }

if __name__ == "__main__":
    print("Municipal / Ag:", run_cycle(dac_heat_w=0.0))
    print("DAC + Municipal:", run_cycle(dac_heat_w=DAC_HEAT_SHARE_W))`;

  // Calibrated transcritical R744 preview model anchored near 55 -> 115 bar.
  // Demonstrates pseudocritical enthalpy glide and P_opt sensitivity in-browser.
  function computePreview(pHigh, tWaterIn, mode) {
    const pLow = 55;
    const tSatLow = 18.2;
    const t1 = 23.2; // 5 K superheat
    const hF = 250.0;
    const hG = 407.0;
    const h1 = 418.0;
    const etaIs = 0.72;
    const t3 = tWaterIn + 5.0; // 5 K pinch approach

    // Pseudocritical temperature and smooth supercritical enthalpy glide
    const tPc = 31.0 + 0.54 * (pHigh - 73.8);
    const width = 6.0 + 0.19 * (pHigh - 73.8);
    const hPc = 355.0 + 0.45 * (pHigh - 90.0);
    const dT = t3 - tPc;
    const h3 = Math.max(256.0, Math.min(410.0, hPc + 58.0 * Math.tanh(dT / width) + 1.9 * dT));

    // Isentropic compression approximation from 55 bar vapor
    const dhIs = 39.0 * Math.log(pHigh / pLow);
    const dhActual = dhIs / etaIs;
    const h2 = h1 + dhActual;
    const t2 = t1 + 1.12 * (pHigh - pLow);

    const h4 = h3;
    const x4 = Math.max(0.0, Math.min(0.99, (h4 - hF) / (hG - hF)));
    const qInSpecific = Math.max(8.0, h1 - h4);

    const mDot = 1000.0 / qInSpecific; // g/s for 1,000 W server load
    const wComp = mDot * dhActual;
    const qTotal = 1000.0 + wComp;
    const qDac = mode === "dac" ? 220.0 : 0.0;
    const qCity = Math.max(0.0, qTotal - qDac);
    const copHeat = qTotal / wComp;
    const pOpt = 2.6 * t3 + 7.5;

    return {
      pLow,
      pHigh,
      t1,
      t2,
      t3,
      t4: tSatLow,
      h1,
      h2,
      h3,
      h4,
      x4,
      mDot,
      wComp,
      qTotal,
      qDac,
      qCity,
      copHeat,
      pOpt,
      isSuboptimal: pHigh < pOpt - 20 && qInSpecific < 48,
    };
  }

  // Approximate CO2 saturation dome coordinates (h [kJ/kg], P [bar])
  const DOME_LIQ = [
    [155, 30], [178, 36], [202, 43], [226, 49], [250, 55],
    [268, 60], [290, 65], [313, 70], [340, 73.77],
  ];
  const DOME_VAP = [
    [340, 73.77], [368, 70], [386, 65], [399, 60], [407, 55],
    [416, 49], [424, 43], [431, 36], [436, 30],
  ];

  function renderPhDiagram(res) {
    const svg = document.getElementById("ph-svg");
    if (!svg) return;

    const W = 540;
    const H = 270;
    const pad = { l: 48, r: 22, t: 18, b: 36 };
    const hMin = 150;
    const hMax = 500;
    const pMin = 30;
    const pMax = 140;

    const x = (h) => pad.l + ((h - hMin) / (hMax - hMin)) * (W - pad.l - pad.r);
    const y = (p) => H - pad.b - ((Math.log(p) - Math.log(pMin)) / (Math.log(pMax) - Math.log(pMin))) * (H - pad.t - pad.b);

    const domePts = [...DOME_LIQ, ...DOME_VAP].map(([h, p]) => `${x(h).toFixed(1)},${y(p).toFixed(1)}`).join(" L ");
    const domePath = `M ${domePts}`;
    const domeFill = `${domePath} Z`;

    const pCritY = y(73.77).toFixed(1);
    const gridP = [40, 55, 73.8, 100, 120, 140];
    const gridH = [200, 250, 300, 350, 400, 450, 500];

    const p1 = [x(res.h1), y(res.pLow)];
    const p2 = [x(Math.min(hMax - 6, res.h2)), y(res.pHigh)];
    const p3 = [x(res.h3), y(res.pHigh)];
    const p4 = [x(res.h4), y(res.pLow)];
    const pCrit = [x(340), y(73.77)];

    svg.innerHTML = `
      <defs>
        <linearGradient id="phHotLine" gradientUnits="userSpaceOnUse" x1="${p2[0].toFixed(1)}" y1="${p2[1].toFixed(1)}" x2="${p3[0].toFixed(1)}" y2="${p3[1].toFixed(1)}">
          <stop offset="0%" stop-color="#FF9D4D" />
          <stop offset="100%" stop-color="#09E8B9" />
        </linearGradient>
      </defs>

      <!-- Horizontal grid -->
      ${gridP.map((p) => `
        <line x1="${pad.l}" y1="${y(p).toFixed(1)}" x2="${W - pad.r}" y2="${y(p).toFixed(1)}"
          stroke="${p === 73.8 ? "rgba(255,157,77,0.3)" : "rgba(205,228,255,0.07)"}"
          ${p === 73.8 ? 'stroke-dasharray="4 4"' : ""} />
        <text x="${pad.l - 8}" y="${(y(p) + 3.5).toFixed(1)}" text-anchor="end"
          fill="${p === 73.8 ? "#FF9D4D" : "#758EB5"}" font-family="JetBrains Mono, monospace" font-size="9">${p === 73.8 ? "73.8" : p}</text>
      `).join("")}

      <!-- Vertical grid -->
      ${gridH.map((h) => `
        <line x1="${x(h).toFixed(1)}" y1="${pad.t}" x2="${x(h).toFixed(1)}" y2="${H - pad.b}"
          stroke="rgba(205,228,255,0.06)" />
        <text x="${x(h).toFixed(1)}" y="${H - pad.b + 15}" text-anchor="middle"
          fill="#758EB5" font-family="JetBrains Mono, monospace" font-size="9">${h}</text>
      `).join("")}

      <!-- Axis labels -->
      <text x="${(pad.l + W - pad.r) / 2}" y="${H - 5}" text-anchor="middle" fill="#9BB3D6"
        font-family="JetBrains Mono, monospace" font-size="9.5">Heat energy inside the CO₂ (kJ/kg)</text>
      <text x="13" y="${(pad.t + H - pad.b) / 2}" text-anchor="middle" fill="#9BB3D6"
        font-family="JetBrains Mono, monospace" font-size="9.5"
        transform="rotate(-90 13 ${(pad.t + H - pad.b) / 2})">Pressure (bar)</text>

      <!-- CO2 Saturation Dome -->
      <path d="${domeFill}" fill="rgba(33,241,147,0.08)" stroke="none" />
      <path d="${domePath}" fill="none" stroke="rgba(171,192,222,0.48)" stroke-width="1.5" />

      <!-- Critical point label (kept clear of 3->4 expansion line at cool return temps) -->
      <circle cx="${pCrit[0].toFixed(1)}" cy="${pCrit[1].toFixed(1)}" r="3" fill="#FF9D4D" />
      <text x="${pad.l + 6}" y="${Number(pCritY) - 5}" fill="#FF9D4D"
        font-family="JetBrains Mono, monospace" font-size="7.9">Crit. 31°C · 73.8 bar</text>

      <!-- Transcritical Cycle Lines -->
      <!-- 1 -> 2 Compression -->
      <line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}"
        stroke="#FF9D4D" stroke-width="2.6" stroke-linecap="round" />
      <!-- 2 -> 3 Supercritical Gas Cooling -->
      <line x1="${p2[0].toFixed(1)}" y1="${p2[1].toFixed(1)}" x2="${p3[0].toFixed(1)}" y2="${p3[1].toFixed(1)}"
        stroke="url(#phHotLine)" stroke-width="3" stroke-linecap="round" />
      <!-- 3 -> 4 Isenthalpic Expansion -->
      <line x1="${p3[0].toFixed(1)}" y1="${p3[1].toFixed(1)}" x2="${p4[0].toFixed(1)}" y2="${p4[1].toFixed(1)}"
        stroke="#09E8B9" stroke-width="2.4" stroke-dasharray="4 3" />
      <!-- 4 -> 1 Boiling at Cold Plate -->
      <line x1="${p4[0].toFixed(1)}" y1="${p4[1].toFixed(1)}" x2="${p1[0].toFixed(1)}" y2="${p1[1].toFixed(1)}"
        stroke="#3DF981" stroke-width="2.8" stroke-linecap="round" />

      <!-- State Nodes -->
      ${[
        { pt: p1, n: "1", c: "#3DF981", dx: 12, dy: 14 },
        { pt: p2, n: "2", c: "#FF9D4D", dx: 12, dy: 14 },
        { pt: p3, n: "3", c: "#F6C165", dx: -12, dy: 14 },
        { pt: p4, n: "4", c: "#09E8B9", dx: -13, dy: 14 },
      ].map(({ pt, n, c, dx, dy }) => `
        <circle cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" r="5" fill="#01122E" stroke="${c}" stroke-width="2.2" />
        <text x="${(pt[0] + dx).toFixed(1)}" y="${(pt[1] + dy).toFixed(1)}" text-anchor="middle"
          fill="#F5F9FF" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">${n}</text>
      `).join("")}

      <!-- Mode caption floating cleanly above nodes 2 & 3 -->
      <text x="${Math.min(Math.max((p2[0] + p3[0]) / 2, 165), W - 115).toFixed(1)}" y="${Math.max(pad.t + 10, p2[1] - 13).toFixed(1)}" text-anchor="middle"
        fill="#F6C165" font-family="JetBrains Mono, monospace" font-size="8.4">Sharing heat (${res.t2.toFixed(0)}°C → ${res.t3.toFixed(0)}°C)</text>
    `;
  }

  function showToast(msg) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-visible");
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
  }

  async function copyText(text, okMsg) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      showToast(okMsg);
    } catch {
      showToast("Copy unavailable — select text manually.");
    }
  }

  function init() {
    // External GitHub/Colab link slot (hidden until configured)
    const extLink = document.getElementById("external-model-link");
    if (extLink && CONFIG.EXTERNAL_MODEL_URL.trim().startsWith("http")) {
      extLink.href = CONFIG.EXTERNAL_MODEL_URL.trim();
      extLink.hidden = false;
    }

    // Mobile nav toggle
    const navToggle = document.querySelector(".nav-toggle");
    const nav = document.getElementById("primary-nav");
    if (navToggle && nav) {
      navToggle.addEventListener("click", () => {
        const open = nav.classList.toggle("is-open");
        navToggle.setAttribute("aria-expanded", String(open));
      });
      nav.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
          nav.classList.remove("is-open");
          navToggle.setAttribute("aria-expanded", "false");
        });
      });
    }

    // Populate CoolProp code viewer
    const codeEl = document.getElementById("coolprop-code");
    if (codeEl) codeEl.textContent = COOLPROP_SCRIPT;

    // Copy & Download handlers
    const copyPyBtn = document.getElementById("copy-py-btn");
    if (copyPyBtn) {
      copyPyBtn.addEventListener("click", () => copyText(COOLPROP_SCRIPT, "Copied shrub_r744_model.py"));
    }

    const downloadPyBtn = document.getElementById("download-py-btn");
    if (downloadPyBtn) {
      downloadPyBtn.addEventListener("click", () => {
        const blob = new Blob([COOLPROP_SCRIPT + "\n"], { type: "text/x-python;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = CONFIG.COOLPROP_SCRIPT_FILENAME;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast("Downloaded shrub_r744_model.py");
      });
    }

    const copyEmailBtn = document.getElementById("copy-email-btn");
    if (copyEmailBtn) {
      copyEmailBtn.addEventListener("click", () => copyText(CONFIG.CONTACT_EMAIL, `Copied ${CONFIG.CONTACT_EMAIL}`));
    }

    // Interactive model state
    let state = {
      pHigh: 115,
      tWaterIn: 40,
      mode: "municipal",
    };

    const slider = document.getElementById("pressure-slider");
    const pressureVal = document.getElementById("pressure-val");
    const poptHint = document.getElementById("popt-hint");
    const kpiCop = document.getElementById("kpi-cop");
    const kpiWork = document.getElementById("kpi-work");
    const kpiT2 = document.getElementById("kpi-t2");
    const kpiT2Sub = document.getElementById("kpi-t2-sub");
    const kpiQout = document.getElementById("kpi-qout");
    const kpiQoutSub = document.getElementById("kpi-qout-sub");
    const warning = document.getElementById("pressure-warning");
    const tbody = document.getElementById("state-table-body");
    const flashEl = document.getElementById("metric-flash");
    const mdotEl = document.getElementById("metric-mdot");

    function update() {
      const res = computePreview(state.pHigh, state.tWaterIn, state.mode);
      if (pressureVal) pressureVal.textContent = `${state.pHigh} bar`;
      if (poptHint) poptHint.innerHTML = `Sweet spot ≈ ${res.pOpt.toFixed(0)} bar`;
      if (kpiCop) kpiCop.textContent = `${res.copHeat.toFixed(2)}×`;
      if (kpiWork) kpiWork.textContent = `${Math.round(res.wComp).toLocaleString()} W`;
      if (kpiT2) kpiT2.textContent = `${Math.round(res.t2)}°C`;
      if (kpiT2Sub) {
        kpiT2Sub.textContent =
          res.t2 >= 80
            ? "hot enough to make 75°C+ water"
            : "too cool for 75°C+ hot water";
      }

      if (kpiQout && kpiQoutSub) {
        if (state.mode === "dac") {
          kpiQout.textContent = `${Math.round(res.qCity).toLocaleString()} W`;
          kpiQoutSub.textContent = `+ ${Math.round(res.qDac)} W for carbon capture`;
        } else {
          kpiQout.textContent = `${Math.round(res.qTotal).toLocaleString()} W`;
          kpiQoutSub.textContent = "for buildings & greenhouses";
        }
      }

      if (warning) warning.hidden = !res.isSuboptimal;
      const gasPct = Math.round(res.x4 * 100);
      if (flashEl) flashEl.textContent = `${gasPct}% gas / ${100 - gasPct}% liquid`;
      if (mdotEl) mdotEl.textContent = `${res.mDot.toFixed(1)} g/s`;

      if (tbody) {
        tbody.innerHTML = `
          <tr data-row="1">
            <td><span class="state-id">1</span></td>
            <td>Leaves AI chips</td>
            <td>${res.pLow.toFixed(0)}</td>
            <td>${res.t1.toFixed(0)}°C</td>
            <td>Warm gas</td>
          </tr>
          <tr data-row="2">
            <td><span class="state-id hot">2</span></td>
            <td>Just squeezed</td>
            <td>${res.pHigh.toFixed(0)}</td>
            <td>${res.t2.toFixed(0)}°C</td>
            <td>Hot fluid</td>
          </tr>
          <tr data-row="3">
            <td><span class="state-id mid">3</span></td>
            <td>Shared heat</td>
            <td>${res.pHigh.toFixed(0)}</td>
            <td>${res.t3.toFixed(0)}°C</td>
            <td>Cooled fluid</td>
          </tr>
          <tr data-row="4">
            <td><span class="state-id">4</span></td>
            <td>Chilled again</td>
            <td>${res.pLow.toFixed(0)}</td>
            <td>${res.t4.toFixed(0)}°C</td>
            <td>Mix (${gasPct}% gas)</td>
          </tr>
        `;
      }

      renderPhDiagram(res);
    }

    if (slider) {
      slider.addEventListener("input", () => {
        state.pHigh = Number(slider.value);
        update();
      });
    }

    document.querySelectorAll("#water-in-select button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#water-in-select button").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.tWaterIn = Number(btn.dataset.temp);
        update();
      });
    });

    document.querySelectorAll("#mode-toggle button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#mode-toggle button").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.mode = btn.dataset.mode;
        update();
      });
    });

    // Subtle hover sync between hero schematic state dots and model table
    document.querySelectorAll(".state-badge").forEach((badge) => {
      badge.addEventListener("mouseenter", () => {
        const s = badge.dataset.state;
        document.querySelectorAll("#state-table-body tr").forEach((row) => {
          row.classList.toggle("is-highlighted", row.dataset.row === s);
        });
      });
      badge.addEventListener("mouseleave", () => {
        document.querySelectorAll("#state-table-body tr").forEach((row) => row.classList.remove("is-highlighted"));
      });
    });

    update();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
