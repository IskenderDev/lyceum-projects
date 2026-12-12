# Откуда взяты скилы

Файлы скопированы из открытых репозиториев. Установщики, `npx` и скрипты сборки не запускались.

| Скил | Источник | Коммит |
|---|---|---|
| vercel-react-best-practices | github.com/vercel-labs/agent-skills, skills/react-best-practices | 18e8440 |
| web-design-guidelines | github.com/vercel-labs/agent-skills, skills/web-design-guidelines | 18e8440 |
| frontend-design-deslop | github.com/samber/cc-skills, skills/frontend-design-deslop | e5d716e |
| ui-ux-pro-max | github.com/nextlevelbuilder/ui-ux-pro-max-skill, .claude/skills/ui-ux-pro-max | 24355cf |

Убрано при копировании:
- react-best-practices: README со сборкой через pnpm;
- web-design-guidelines: раздел о скачивании новой версии правил из сети (правила уже лежат в references/command.md);
- frontend-design-deslop: тестовые примеры evals;
- ui-ux-pro-max: тесты и скрипт проверки данных.

Скрипты ui-ux-pro-max (scripts/*.py) используют только стандартную библиотеку Python и локальные CSV, без сети и без установки пакетов.
