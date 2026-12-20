-- Убираем «Отрасль»: она повторяла «Тематику».
-- Чтобы ничего не потерять, отрасль каждого проекта становится его ключевым словом
-- (кроме «Другое»), и поиск по старым словам вроде «AgroTech» продолжает работать.

INSERT INTO "Tag" ("id", "name", "kind")
SELECT 'ind_' || md5(i."name"), i."name", 'KEYWORD'::"TagKind"
FROM "Industry" i
WHERE i."name" <> 'Другое'
  AND EXISTS (SELECT 1 FROM "Project" p WHERE p."industryId" = i."id")
ON CONFLICT ("kind", "name") DO NOTHING;

INSERT INTO "ProjectTag" ("projectId", "tagId")
SELECT p."id", t."id"
FROM "Project" p
JOIN "Industry" i ON i."id" = p."industryId"
JOIN "Tag" t ON t."kind" = 'KEYWORD' AND t."name" = i."name"
WHERE i."name" <> 'Другое'
ON CONFLICT DO NOTHING;

ALTER TABLE "Project" DROP CONSTRAINT "Project_industryId_fkey";
ALTER TABLE "Project" DROP COLUMN "industryId";
DROP TABLE "Industry";
