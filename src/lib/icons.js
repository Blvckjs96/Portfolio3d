// Lucide icon nodes, usable outside React (3D panel textures) so DOM and scene share one icon set.
import { __iconNode as code } from "lucide-react/dist/esm/icons/code-xml.mjs";
import { __iconNode as database } from "lucide-react/dist/esm/icons/database.mjs";
import { __iconNode as shield } from "lucide-react/dist/esm/icons/shield-check.mjs";
import { __iconNode as chat } from "lucide-react/dist/esm/icons/message-square-text.mjs";

export const NODES = { code, database, security: shield, chat };

export function iconSvg(node, color = "#ffffff", size = 256, strokeWidth = 1.6) {
  const body = node
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ");
      return `<${tag} ${a}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
