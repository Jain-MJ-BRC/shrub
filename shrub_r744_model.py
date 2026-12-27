"""
Shrub — Closed-Loop Transcritical R744 (CO2) Thermodynamic Cycle Model
======================================================================
Steady-state 1 kW compute reference model using CoolProp (Span-Wagner EOS).
Validates server cold-plate boiling, supercritical compression, and 75°C+
heat recovery for DAC regeneration, municipal heating, and agriculture.

Install: pip install CoolProp
Run:     python shrub_r744_model.py
"""

from CoolProp.CoolProp import PropsSI

FLUID = "CO2"

# --- Design Parameters (1 kW AI Server Reference Load) ---
Q_SERVER_W = 1000.0          # Server rack heat load [W]
P_LOW_BAR = 55.0             # Evaporator pressure [bar] (T_sat ≈ 18.2°C)
P_HIGH_BAR = 115.0           # Gas cooler supercritical pressure [bar]
SUPERHEAT_K = 5.0            # Compressor suction superheat [K]
ETA_IS = 0.72                # Compressor isentropic efficiency [-]
T_WATER_IN_C = 40.0          # Municipal / greenhouse return water [°C]
HX_APPROACH_K = 5.0          # Minimum gas-cooler pinch approach [K]
DAC_HEAT_SHARE_W = 220.0     # Optional Phase 2 DAC thermal draw [W]


def run_cycle(
    q_server_w: float = Q_SERVER_W,
    p_low_bar: float = P_LOW_BAR,
    p_high_bar: float = P_HIGH_BAR,
    superheat_k: float = SUPERHEAT_K,
    eta_is: float = ETA_IS,
    t_water_in_c: float = T_WATER_IN_C,
    hx_approach_k: float = HX_APPROACH_K,
    dac_heat_w: float = 0.0,
) -> dict:
    p_low = p_low_bar * 1e5
    p_high = p_high_bar * 1e5

    # State 1: Vapor leaving cold plate (superheated for compressor protection)
    t_sat_low = PropsSI("T", "P", p_low, "Q", 1, FLUID)
    t1 = t_sat_low + superheat_k
    h1 = PropsSI("H", "P", p_low, "T", t1, FLUID)
    s1 = PropsSI("S", "P", p_low, "T", t1, FLUID)
    assert t1 > t_sat_low, "Compressor inlet must remain superheated vapor."

    # State 2: Supercritical CO2 leaving compressor
    h2s = PropsSI("H", "P", p_high, "S", s1, FLUID)
    h2 = h1 + (h2s - h1) / eta_is
    t2 = PropsSI("T", "P", p_high, "H", h2, FLUID)

    # State 3: Supercritical CO2 leaving gas cooler
    t3 = (t_water_in_c + 273.15) + hx_approach_k
    h3 = PropsSI("H", "P", p_high, "T", t3, FLUID)

    # State 4: Two-phase expansion valve outlet (isenthalpic)
    h4 = h3
    t4 = PropsSI("T", "P", p_low, "H", h4, FLUID)
    x4 = PropsSI("Q", "P", p_low, "H", h4, FLUID)

    # Specific energy balance [J/kg]
    q_in = h1 - h4
    w_comp = h2 - h1
    q_out = h2 - h3
    if q_in <= 0:
        raise ValueError(
            f"No cooling capacity at P_high={p_high_bar} bar, T3={t3-273.15:.1f}°C. "
            "Raise P_high above the transcritical optimum."
        )

    m_dot = q_server_w / q_in
    power_comp_w = m_dot * w_comp
    heat_total_w = m_dot * q_out
    heat_city_w = max(0.0, heat_total_w - dac_heat_w)
    cop_heat = heat_total_w / power_comp_w
    p_opt_bar = 2.6 * (t3 - 273.15) + 7.5

    return {
        "m_dot_g_s": m_dot * 1000.0,
        "power_comp_w": power_comp_w,
        "heat_total_w": heat_total_w,
        "heat_dac_w": dac_heat_w,
        "heat_city_w": heat_city_w,
        "cop_heat": cop_heat,
        "p_opt_bar": p_opt_bar,
        "flash_x4": x4,
        "states": [
            ("1", "Cold plate exit", p_low_bar, t1 - 273.15, h1 / 1000.0),
            ("2", "Compressor discharge", p_high_bar, t2 - 273.15, h2 / 1000.0),
            ("3", "Gas cooler exit", p_high_bar, t3 - 273.15, h3 / 1000.0),
            ("4", "Expansion outlet", p_low_bar, t4 - 273.15, h4 / 1000.0),
        ],
    }


def print_report(label: str, res: dict) -> None:
    print(f"\n=== {label} ===")
    for sid, name, p_bar, t_c, h_kj in res["states"]:
        print(f"  State {sid} ({name:<22s}): {p_bar:5.1f} bar | {t_c:6.1f} °C | {h_kj:6.1f} kJ/kg")
    print(f"  Mass flow rate    : {res['m_dot_g_s']:.2f} g/s")
    print(f"  Flash fraction x4 : {res['flash_x4']:.2f}")
    print(f"  Compressor power  : {res['power_comp_w']:.1f} W")
    print(f"  Total heat out    : {res['heat_total_w']:.1f} W")
    if res["heat_dac_w"] > 0:
        print(f"  DAC thermal draw  : {res['heat_dac_w']:.1f} W")
        print(f"  Municipal / Ag    : {res['heat_city_w']:.1f} W")
    print(f"  Heating COP       : {res['cop_heat']:.2f}")
    print(f"  Optimal P_high ~  : {res['p_opt_bar']:.1f} bar")


if __name__ == "__main__":
    print_report("Shrub Municipal / Ag Mode (115 bar, Tw,in=40°C)", run_cycle(dac_heat_w=0.0))
    print_report("Shrub DAC + Municipal Cascade (115 bar, Tw,in=40°C)", run_cycle(dac_heat_w=DAC_HEAT_SHARE_W))
