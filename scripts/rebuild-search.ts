import "dotenv/config";
import { rebuildSearchText } from "@/lib/searchText";
import { prisma } from "@/lib/db";
rebuildSearchText().then(() => prisma.$disconnect()).then(() => console.log("Текст для поиска пересобран"));
