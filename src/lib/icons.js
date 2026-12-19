// Lucide icon nodes, usable outside React (3D panel textures) so DOM and scene share one icon set.
import { __iconNode as code } from "lucide-react/dist/esm/icons/code-xml.mjs";
import { __iconNode as database } from "lucide-react/dist/esm/icons/database.mjs";
import { __iconNode as shield } from "lucide-react/dist/esm/icons/shield-check.mjs";
import { __iconNode as chat } from "lucide-react/dist/esm/icons/message-square-text.mjs";
import { __iconNode as workflow } from "lucide-react/dist/esm/icons/workflow.mjs";
import { __iconNode as face } from "lucide-react/dist/esm/icons/scan-face.mjs";
import { __iconNode as utensils } from "lucide-react/dist/esm/icons/utensils.mjs";
import { __iconNode as atom } from "lucide-react/dist/esm/icons/atom.mjs";
import { __iconNode as braces } from "lucide-react/dist/esm/icons/braces.mjs";
import { __iconNode as terminal } from "lucide-react/dist/esm/icons/terminal.mjs";
import { __iconNode as server } from "lucide-react/dist/esm/icons/server.mjs";
import { __iconNode as zap } from "lucide-react/dist/esm/icons/zap.mjs";
import { __iconNode as leaf } from "lucide-react/dist/esm/icons/leaf.mjs";
import { __iconNode as boxes } from "lucide-react/dist/esm/icons/boxes.mjs";
import { __iconNode as layers } from "lucide-react/dist/esm/icons/layers.mjs";

export const NODES = { code, database, security: shield, chat, workflow, face, utensils, atom, braces, terminal, server, zap, leaf, boxes, layers };

const PATHS = {
  path: (a) => new Path2D(a.d),
  circle: (a) => { const p = new Path2D(); p.arc(+a.cx, +a.cy, +a.r, 0, Math.PI * 2); return p; },
  ellipse: (a) => { const p = new Path2D(); p.ellipse(+a.cx, +a.cy, +a.rx, +a.ry, 0, 0, Math.PI * 2); return p; },
  line: (a) => new Path2D(`M${a.x1} ${a.y1}L${a.x2} ${a.y2}`),
  rect: (a) => { const p = new Path2D(); p.roundRect(+a.x || 0, +a.y || 0, +a.width, +a.height, +a.rx || 0); return p; },
};
export function drawIcon(g, node, x, y, size, color, stroke = 1.5) {
  g.save();
  g.translate(x, y); g.scale(size / 24, size / 24);
  g.strokeStyle = color; g.lineWidth = stroke; g.lineCap = g.lineJoin = "round";
  node.forEach(([tag, attrs]) => PATHS[tag] && g.stroke(PATHS[tag](attrs)));
  g.restore();
}
