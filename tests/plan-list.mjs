// What GitHub Pages makes of plans/index.json, for the test servers.
import fs from 'node:fs';
import path from 'node:path';
export const planList = (site) => JSON.stringify(fs.readdirSync(path.join(site, 'plans')).filter((f) => f.endsWith('.txt')).sort());
