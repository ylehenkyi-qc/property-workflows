# Середовища: прод і staging (WS11, трек A)

Станом на 2026-11-29. Секретів і ключів тут немає; ref (ідентифікатор проєкту Supabase з його адреси) не секрет.

| | Прод | Staging |
|---|---|---|
| Гілка | `main` | `staging` (отримує зміни лише з `main`) |
| Адреса | https://pmwp-ylehenkyi.vercel.app | https://pmwp-ylehenkyi-git-staging-yevhen-qc.vercel.app (за захистом Vercel) |
| Проєкт Supabase, ref | `hgtkqyrlyhdcybmmjvbu` | `opnrtcubvlvdjxwucxqm` |
| `/api/health` | `"appEnv":"production"`, `"supabaseRef":"hgtkqyrlyhdcybmmjvbu"` | `"appEnv":"staging"`, `"supabaseRef":"opnrtcubvlvdjxwucxqm"` |
| Змінні Vercel з базою | лише Production | Preview (усі гілки) — і PR-preview теж ходять у staging |
| Змінна лише для гілки | — | `APP_ENV=staging` (Preview, гілка `staging`) |
| Міграції | CI, job `db-deploy` (після staging) | CI, job `db-deploy-staging` (спершу) |
| Дані | справжні користувачі продукту | лише синтетичні (`*@example.test`), прод-дані не копіюємо |

## Докази

- Міграції в staging через CI, job друкує «Ціль міграцій: проєкт opnrtcubvlvdjxwucxqm (staging)», крок «Apply migrations» — success, далі `db-deploy` проду:
  https://github.com/ylehenkyi-qc/property-workflows/actions/runs/46269333955
- Те саме із seed у staging (`include_seed_staging`):
  https://github.com/ylehenkyi-qc/property-workflows/actions/runs/46270106900
- Smoke деплою `staging` із обходом захисту, у журналі `appEnv: staging`, `supabaseRef` staging:
  https://github.com/ylehenkyi-qc/property-workflows/actions/runs/46272660394
- Smoke проду (`appEnv: production`, `supabaseRef` проду):
  https://github.com/ylehenkyi-qc/property-workflows/actions/runs/46272477733

## Як `staging` отримує зміни

Лише з `main`, без окремої розробки: `git fetch origin`, `git switch staging`, `git merge origin/main`, `git push`.
Схему бази staging оновлює CI ще на злитті в `main`, тож код і схема збігаються.

Перший коміт `staging` — порожній (`b44a91d`): Vercel не збирає окремий деплой для гілки, чий коміт уже розгорнуто з
`main`, а нам потрібен деплой саме гілки `staging` зі своєю змінною `APP_ENV`.
