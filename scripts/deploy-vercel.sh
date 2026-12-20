#!/usr/bin/env bash
# Публикация на Vercel: проект, база Neon, секреты, демо-данные.
# Повторный запуск безопасен: база с данными не перезаписывается.
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT="${VERCEL_PROJECT:-lyceum-projects}"
vc() { npx -y vercel@latest "$@"; }
say() { printf '\n\033[1m%s\033[0m\n' "$1"; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

[ -d node_modules ] || npm install

say "1/5. Вход в Vercel"
vc whoami || vc login

say "2/5. Проект $PROJECT"
[ -f .vercel/project.json ] || vc link --project "$PROJECT"

pull_db() {
  rm -f "$TMP/env"
  vc env pull "$TMP/env" --environment development --yes >/dev/null
  DB_URL="$(node -e '
    const e = require("dotenv").parse(require("fs").readFileSync(process.argv[1]));
    process.stdout.write(e.DATABASE_URL_UNPOOLED || e.DATABASE_URL || "");
  ' "$TMP/env")"
}

say "3/5. База данных"
pull_db
if [ -z "$DB_URL" ]; then
  echo "Подключаю Neon. Выберите бесплатный план (Free) и регион Washington D.C. (iad1): там же работают функции сайта, см. vercel.json."
  vc integration add neon --environment production --environment development --no-env-pull
  pull_db
fi
[ -n "$DB_URL" ] || { echo "Не вижу DATABASE_URL в проекте. Откройте Storage в Vercel и подключите базу к проекту, затем запустите скрипт снова."; exit 1; }

vc env ls production > "$TMP/names" 2>&1
grep -q AUTH_SECRET "$TMP/names" || openssl rand -base64 32 | tr -d '\n' | vc env add AUTH_SECRET --environment production --sensitive

say "4/5. Таблицы и демо-данные"
export DATABASE_URL="$DB_URL"
npx prisma generate >/dev/null
npm run db:migrate
USERS="$(node -e '
  const { Client } = require("pg");
  (async () => {
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    const r = await c.query("SELECT count(*)::int AS n FROM \"User\"");
    process.stdout.write(String(r.rows[0].n));
    await c.end();
  })().catch((e) => { console.error(e.message); process.exit(1); });
')"
SEEDED=""
if [ "$USERS" = "0" ]; then
  export SEED_ADMIN_PASSWORD="$(openssl rand -hex 6)"
  export SEED_MASTER_A_PASSWORD="$(openssl rand -hex 6)"
  export SEED_MASTER_B_PASSWORD="$(openssl rand -hex 6)"
  npm run db:seed >/dev/null
  SEEDED=1
else
  echo "В базе уже есть данные, демо не загружаю."
fi
unset DATABASE_URL

say "5/5. Публикация"
vc deploy --prod --yes

say "Готово. Адрес сайта напечатан выше."
if [ -n "$SEEDED" ]; then
  echo "Сохраните пароли, второй раз они не покажутся:"
  echo "  Администратор: admin@lyceum.test / $SEED_ADMIN_PASSWORD"
  echo "  Мастер А:      master.a@lyceum.test / $SEED_MASTER_A_PASSWORD"
  echo "  Мастер Б:      master.b@lyceum.test / $SEED_MASTER_B_PASSWORD"
fi
