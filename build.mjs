/**
 * Compiles every folder in packs-source/ into a LevelDB pack of the same
 * name under packs/. Foundry must be closed (or the world shut down) when
 * this runs, or the databases will be locked.
 *
 * Usage: npm run build
 */
import { compilePack } from "@foundryvtt/foundryvtt-cli";
import { readdirSync, rmSync } from "fs";

const SOURCE_ROOT = "packs-source";

for (const entry of readdirSync(SOURCE_ROOT, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  try {
    rmSync(`packs/${entry.name}`, { recursive: true, force: true });
    await compilePack(`${SOURCE_ROOT}/${entry.name}`, `packs/${entry.name}`, { log: false });
    console.log(`compiled ${entry.name}`);
  } catch (err) {
    console.error(`FAILED to compile pack "${entry.name}": ${err.message}`);
    console.error("If the error mentions a lock, close Foundry and run the build again.");
    process.exit(1);
  }
}
console.log("All packs compiled.");
