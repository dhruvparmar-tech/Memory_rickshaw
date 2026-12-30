/**
 * Every colour and light in the city lives here. Later, each passenger's memory is a new theme:
 * the same streets, painted and lit differently.
 */
export interface Theme {
  name: string;
  sky: { top: string; middle: string; horizon: string; sun: string };
  fog: [number, number];
  light: { sun: string; sunPower: number; sky: string; bounce: string; skyPower: number; dir: [number, number, number] };
  walls: string[];
  /** Special streets that keep to a few colours, by block name. */
  streets: Record<string, string[]>;
  trims: string[];
  dados: string[];
  cloth: string[];
  shutters: string[];
  road: string;
  paving: string;
  dirt: string;
  grass: string;
  leaf: string[];
  water: [string, string];
}

export const TODAY: Theme = {
  name: "today",
  sky: { top: "#4f86c6", middle: "#a9c9dc", horizon: "#f6d3a2", sun: "#fff0c4" },
  fog: [110, 560],
  light: { sun: "#ffd9a0", sunPower: 2.9, sky: "#d3def2", bounce: "#dba878", skyPower: 2.35, dir: [-0.62, 0.6, 0.42] },
  walls: ["#e5a93c", "#e2887c", "#7fb79a", "#5e97c9", "#ecd9ae", "#cf6f4a", "#b18bbf", "#4ea6a0", "#e6c06a", "#d9e0cf", "#d2647a"],
  streets: {
    "Blue Houses": ["#3f7fc4", "#5a98d6", "#7db2e2", "#2f69ab", "#9cc6ea"],
    "Shiv Mandir": ["#ecd9ae", "#e9b45e"],
    "Boat Street": ["#e9e4d4", "#4ea6a0", "#7db2e2", "#ecd9ae"],
    "Ghat Road": ["#e9e4d4", "#e5a93c", "#ecd9ae", "#e2887c"],
    "Kite Street": ["#d2647a", "#e2887c", "#e5a93c", "#b18bbf"],
    "Rani Bagh": ["#e2887c"],
  },
  trims: ["#f6eedb", "#f3dcae", "#fbf7ec", "#7a3b2e", "#285e63"],
  dados: ["#8d3b34", "#2f6b5e", "#355a8c", "#a2542f", "#6b4a7d"],
  cloth: ["#d8334a", "#f0a51e", "#2f8f83", "#7b3fa0", "#f4ead2", "#e8642c", "#2b6cb8", "#e6589b"],
  shutters: ["#2f7d6b", "#8d3b34", "#2b6cb8", "#6b3f2a", "#d88a1d"],
  road: "#8f8a85",
  paving: "#c9b393",
  dirt: "#c59a6a",
  grass: "#86a650",
  leaf: ["#5d8f3c", "#4c8240", "#7aa044", "#3f7a48"],
  water: ["#2b7f8f", "#8fd0c4"],
};
