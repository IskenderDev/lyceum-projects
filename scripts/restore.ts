import "dotenv/config";
import fs from "fs/promises";
import { restoreAll } from "../src/lib/backup";
import { rebuildSearchText } from "../src/lib/searchText";
import { prisma } from "../src/lib/db";
import { getStored } from "../src/lib/storage";

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Укажите файл копии: npx tsx scripts/restore.ts путь/к/backup.json");
  const text = await fs.readFile(file, "utf8").catch(async () => (await getStored(file)).toString("utf8"));
  await restoreAll(JSON.parse(text));
  await rebuildSearchText();
  console.log("Восстановлено из", file);
  await prisma.$disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
