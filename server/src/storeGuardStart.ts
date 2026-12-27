/** Imported first in index.ts: some stores load while their module is imported. */
import { checkStoreFiles, damagedStoreCopies, refuseIfDamaged } from "./storeGuard.js";

checkStoreFiles();
const copies = damagedStoreCopies();
if (copies.length) {
  console.error(
    `[data] ${copies.length} kept file(s) with damaged data need attention. Delete them when done:\n  ` +
      copies.join("\n  ")
  );
}
// Read during the import. The unlocks have to wait for .env, which can move them.
refuseIfDamaged("rooms.json");
