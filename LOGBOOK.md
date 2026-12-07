# LOGBOOK — DANGEN MASTERS

Навчальний проєкт «Розробка продукту за допомогою ШІ та Jira», 07.12.2026.

- Jira: проєкт **EXP** «DANGEN MASTERS» — https://ssv0202ssv.atlassian.net/jira/software/projects/EXP/boards/34
- GitHub: https://github.com/nazar020210gyv/zoryanyi-zbyrach (теги `v0.0.1`, `v0.1`, `v0.3`, `v0.5`)
- Усі скриншоти — у папці [`screenshots/`](screenshots/).

## 1. Дошка Jira з усіма задачами в Done

| Скриншот | Що на ньому |
|----------|-------------|
| [31-FINAL-jira-board-all-done.jpg](screenshots/31-FINAL-jira-board-all-done.jpg) | Дошка: «К выполнению» 0, «В работе» 0, «Готово» 10 |
| [32-FINAL-jira-list-EXP-1-10.jpg](screenshots/32-FINAL-jira-list-EXP-1-10.jpg) | Список EXP-1…EXP-10 (усі закреслені — Done), виконавець |

Усі задачі — тип **Task (Задача)**, виконавець Nazar NS, пріоритет High, дедлайн 2026-12-07.

| Ключ | Етап | Задача |
|------|------|--------|
| EXP-1 | 1. Ініціація | Створити проєкт і дошку в Jira |
| EXP-2 | 2. Збір вимог | Скласти вимоги до гри за допомогою ШІ і записати їх у задачу |
| EXP-3 | 3. Документація | Скласти документ вимог і README для гри |
| EXP-4 | 4. Інфраструктура | Створити репозиторій GitHub зі структурою проєкту, .gitignore і .env |
| EXP-5 | 5. Changelog (0.0.1) | Створити CHANGELOG з першим записом версії 0.0.1 |
| EXP-6 | 6. Ітерація 1 (0.1) | Змінити концепцію на платформер Boss Brawl і створити прототип 0.1 |
| EXP-7 | 6. Ітерація 1 (0.1) | Змінити концепцію на DANGEN MASTERS і покращити графіку прототипу 0.1 |
| EXP-8 | 7. Ітерація 2 (0.3) | Додати боса Professor Quark і здоров'я героя |
| EXP-9 | 7. Ітерація 2 (0.3) | [BUG] Виправити: снаряди героя з землі пролітають під Professor Quark |
| EXP-10 | 8. Ітерація 3 (0.5) | Додати фінального боса DANGEN, екран перемоги, паузу і рекорд |

Рух задач по дошці: [01](screenshots/01-EXP-1-created-todo.jpg) (To Do) → [02](screenshots/02-EXP-1-comment-screenshot.jpg) (коментар) → [03](screenshots/03-EXP-1-done-board.jpg) (Done); також [04](screenshots/04-EXP-2-created-todo.jpg), [06](screenshots/06-EXP-3-created-todo.jpg), [09](screenshots/09-board-EXP-1-3-done.jpg), [10](screenshots/10-EXP-4-created-todo.jpg), [12](screenshots/12-board-EXP-1-4-done.jpg), [14](screenshots/14-EXP-6-created-todo.jpg).

## 2. Вимоги

| Скриншот | Що на ньому |
|----------|-------------|
| [05-EXP-2-requirements.jpg](screenshots/05-EXP-2-requirements.jpg) | Вимоги в коментарі задачі EXP-2 |
| [07-EXP-3-README.jpg](screenshots/07-EXP-3-README.jpg), [08-EXP-3-requirements.jpg](screenshots/08-EXP-3-requirements.jpg) | README і документ вимог |

> Примітка: за ТЗ вимоги пише сусід по парті. За рішенням виконавця вимоги згенеровано за допомогою ШІ (Claude),
> а концепцію продукту двічі змінено на прохання виконавця: «Зоряний збирач» → «Boss Brawl» → **DANGEN MASTERS**.
> Актуальні вимоги — [docs/requirements.md](docs/requirements.md).

## 3. Репозиторій: папки, docs, .gitignore, .env

| Скриншот | Що на ньому |
|----------|-------------|
| [11-EXP-4-github-repo.jpg](screenshots/11-EXP-4-github-repo.jpg) | GitHub: `docs/`, `scripts/`, `src/`, `screenshots/`, `.env`, `.gitignore`, README |

Опис змінних `.env` (`PORT`, `HOST`) — у [README.md](README.md#змінні-оточення-env).

## 4. CHANGELOG з версіями до 0.5

| Скриншот | Що на ньому |
|----------|-------------|
| [13-EXP-5-changelog-0.0.1.jpg](screenshots/13-EXP-5-changelog-0.0.1.jpg) | Перший запис 0.0.1 на GitHub |

Повний журнал (0.0.1, 0.1, 0.3, 0.5) — [CHANGELOG.md](CHANGELOG.md).

## 5. Продукт у роботі

**Версія 0.1** (тег `v0.1`)

- [17-EXP-7-menu-v0.1.jpg](screenshots/17-EXP-7-menu-v0.1.jpg) — головне меню
- [18-EXP-7-fight-v0.1.jpg](screenshots/18-EXP-7-fight-v0.1.jpg) — герой стріляє по тренувальному роботу
- Попередні прототипи до зміни концепції: [15](screenshots/15-EXP-6-old-star-game.jpg), [16](screenshots/16-EXP-6-boss-brawl-v0.1.jpg)

**Версія 0.3** (тег `v0.3`)

- [19-EXP-8-quark-intro.jpg](screenshots/19-EXP-8-quark-intro.jpg) — заставка ROUND 1, Professor Quark
- [22-EXP-9-fixed-ground-shots-hit.jpg](screenshots/22-EXP-9-fixed-ground-shots-hit.jpg) — бій, кислота, лазер
- [23-EXP-8-win-screen.jpg](screenshots/23-EXP-8-win-screen.jpg) — перемога над Quark (у 0.3)
- [24-EXP-8-game-over.jpg](screenshots/24-EXP-8-game-over.jpg) — GAME OVER

**Версія 0.5** (тег `v0.5`)

- [25-EXP-10-round2-dangen-intro.jpg](screenshots/25-EXP-10-round2-dangen-intro.jpg) — ROUND 2, DANGEN
- [26-EXP-10-dangen-phase2-fireballs.jpg](screenshots/26-EXP-10-dangen-phase2-fireballs.jpg) — друга фаза, віяло вогняних куль
- [27-EXP-10-dangen-fire-pillars.jpg](screenshots/27-EXP-10-dangen-fire-pillars.jpg) — вогняні стовпи
- [28-EXP-10-pause.jpg](screenshots/28-EXP-10-pause.jpg) — пауза
- [29-EXP-10-victory.jpg](screenshots/29-EXP-10-victory.jpg) — VICTORY з часом і рекордом
- [30-EXP-10-menu-best-time.jpg](screenshots/30-EXP-10-menu-best-time.jpg) — меню з рекордом

> Скриншоти 0.5 зроблено з тестовим станом (час/рекорд задано тестом); після зйомки тестовий рекорд видалено.

## 6. Задача з багом, прив'язана до задачі функції

| Скриншот | Що на ньому |
|----------|-------------|
| [20-BUG-bullets-pass-under-quark.jpg](screenshots/20-BUG-bullets-pass-under-quark.jpg) | **До виправлення:** снаряди героя з землі пролітають під Professor Quark, HP боса 70/70 |
| [21-EXP-9-bug-linked-to-EXP-8.jpg](screenshots/21-EXP-9-bug-linked-to-EXP-8.jpg) | EXP-9 → «Связанные задачи»: **blocks EXP-8** |
| [22-EXP-9-fixed-ground-shots-hit.jpg](screenshots/22-EXP-9-fixed-ground-shots-hit.jpg) | **Після виправлення:** постріли з землі влучають (HP боса знижується) |

Баг знайдено під час перевірки FR-3 (не створено штучно). Виправлення — окремий коміт `8f9c34d`.
