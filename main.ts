// Moonlit Rescue hand-in program (Node 22).
// Copies the static game and its screenshots into the output directory
// and writes dossier.json exactly as the kit library builds it, so the
// judge reads the same dossier the gate recomputes. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// The scorer's caps for this bounty; only the text cap shapes the bytes,
// the rest refuse an entry the gate would refuse anyway.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  max_images: 4,
  max_image_bytes: 262144,
  index_html_max_bytes: 1048576,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });

const dossier = buildDossier(out, caps);
writeFileSync(join(out, "dossier.json"), dossier);
console.log(
  "Moonlit Rescue handed in: game/, screenshots/ and dossier.json (" +
    dossier.length + " bytes) in " + out);
