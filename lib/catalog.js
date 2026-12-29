import { windowTool } from './reviews/window.js';
import { library } from './reviews/library.js';
import { handover } from './reviews/handover.js';
import { drill } from './reviews/drill.js';
import { telemetry } from './reviews/telemetry.js';
import { cdu } from './reviews/cdu.js';
import { corrosion } from './reviews/corrosion.js';
import { cfd } from './reviews/cfd.js';
import { diligence } from './reviews/tdd.js';
import { intelligence } from './reviews/idc.js';

export const tools = [
  windowTool,
  library,
  handover,
  drill,
  telemetry,
  cdu,
  corrosion,
  cfd,
  diligence,
  intelligence,
];
export function bySlug(key) {
  const tool = tools.find((t) => t.slug === key || t.name === key);
  if (!tool) throw new Error('Unknown tool. Use list for available names.');
  return tool;
}
