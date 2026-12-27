# Flowing Short

[![CI](https://github.com/Nastoiker/flowing-short/actions/workflows/ci.yml/badge.svg)](https://github.com/Nastoiker/flowing-short/actions/workflows/ci.yml)

Сайт коротких видео: Next.js, NestJS, Prisma/SQLite и Kafka. Требуются Docker Compose **2.24.4+** и Node.js **22**. SQLite рассчитана на один экземпляр backend.

## Демо без установки

[Открыть в GitHub Codespaces](https://codespaces.new/Nastoiker/flowing-short?ref=main&quickstart=1). Выберите 2 ядра, дождитесь Demo ready и откройте порт 13010 во вкладке Ports. Для входа используйте `demo@example.test` и `DemoPassword123!`. Демо запускает Kafka, API и интерфейс с вымышленными данными. Для повторного запуска выполните `bash scripts/codespaces.sh`.

Оставьте порт приватным. Для собеседования можно показать экран. После демонстрации остановите Codespace на [странице окружений](https://github.com/codespaces), а ненужные окружения удалите для освобождения места. Перед запуском проверьте остаток [бесплатной квоты](https://docs.github.com/en/billing/reference/product-usage-included). Ссылка создаёт окружение в аккаунте посетителя.

## Локальный запуск

```sh
node scripts/setup.mjs
docker compose up -d --build --wait
```

Сайт: http://localhost:3000. `setup.mjs` создаёт случайный JWT-секрет в игнорируемом `.env` и сохраняет существующий файл. Compose применяет миграции без сброса БД; данные, загруженные файлы и Kafka хранятся в постоянных томах. `docker compose down` сохраняет данные; **не используйте `down -v` для рабочего проекта**.

Лента загружается страницами и поддерживает сортировку; раздел `/creators` показывает каталог авторов, обновляемый через Kafka. [Структура кода, DDD и границы согласованности](docs/architecture.md).

Для демонстрации с синтетическими данными используйте отдельный стек:

```sh
docker compose -p flowing-short-test -f compose.yaml -f compose.test.yaml up -d --build --wait
docker compose -p flowing-short-test -f compose.yaml -f compose.test.yaml exec -T backend npx prisma db seed
```

Сайт демо: http://localhost:13000, API: http://localhost:18000. Учётная запись `demo@example.test` / `DemoPassword123!`. Seed запускается только при явном разрешении в demo/test-базе, повторный запуск не создаёт дубли и не обновляет существующие записи. Почта и Telegram выключены по умолчанию; тесты не используют внешние аккаунты, платежи или production-данные.

## Бесплатная ссылка для клиента

Для управления несколькими демо откройте **`start-admin.cmd`**. Локальная панель: **http://127.0.0.1:13200**. Она показывает проекты и текущие Cloudflare-ссылки, запускает подготовленный проект, закрывает только публичный доступ или останавливает весь проект с сохранением данных. Docker Desktop должен работать. Панель не публикуется наружу; закрытие её окна не останавливает демо. [Настройка проектов и проверки панели](tools/local-admin/README.md).

На Windows откройте Docker Desktop и дважды нажмите `start-demo.cmd`. Скопируйте напечатанную HTTPS-ссылку клиенту. `stop-demo.cmd` закрывает публичный доступ. Аналогичные команды из терминала:

```sh
node scripts/demo.mjs start
node scripts/demo.mjs status
node scripts/demo.mjs stop
```

`start` поднимает отдельный проект `flowing-short-client-demo` с собственной БД, Kafka, загрузками и случайным секретом в игнорируемом `.runtime/demo.env`, повторно заполняет демо без дублей и выводит HTTPS-ссылку `trycloudflare.com`. Локальный адрес — http://localhost:13010. Демо-аккаунт: `demo@example.test` / `DemoPassword123!`. Ссылку можно отправить клиенту; доступ открыт любому, кто её знает. Не загружайте конфиденциальные материалы. `stop` закрывает публичный доступ, сохраняя данные. Повторный `start` при работающем tunnel сохраняет ссылку; после остановки tunnel будет новый адрес.

Это бесплатный временный показ с вашего компьютера, без аккаунта, домена и карты: компьютер, Docker и интернет должны работать, сон компьютера прерывает доступ. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) не гарантирует доступность и меняет адрес при новом запуске. Для постоянного адреса и независимости от компьютера потребуется отдельный хостинг. Стенд не участвует в тестах отказа CI. Видео в seed синтетическое — перед встречей добавьте свои разрешённые демонстрационные материалы.

## Проверки

```sh
npm ci --prefix backend
npm ci --prefix frontend
npm run typecheck --prefix backend
npm run build --prefix backend
npm test --prefix backend -- --runInBand
npm run test:integration --prefix backend
npm run test:migrations --prefix backend
node scripts/check-boundaries.mjs
npm run build --prefix frontend
npm run typecheck --prefix frontend
npx --prefix frontend playwright install chromium
```

Интеграционные тесты сами создают отдельную SQLite-базу. После запуска и seed тестового Compose:

```sh
# bash; в PowerShell: $env:PLAYWRIGHT_BASE_URL='http://127.0.0.1:13000'
export PLAYWRIGHT_BASE_URL=http://127.0.0.1:13000
npm run test:e2e --prefix frontend
docker compose -p flowing-short-test -f compose.yaml -f compose.test.yaml exec -T -e API_URL=http://127.0.0.1:8000 backend node --test test/kafka.integration.cjs
export COMPOSE_PROJECT_NAME=flowing-short-test ALLOW_SYNTHETIC_TESTS=true API_URL=http://127.0.0.1:18000
node scripts/test-health.mjs
```

Последний тест временно ломает доступ к таблице тестовой SQLite и останавливает Kafka, проверяет HTTP 503, восстановление, доставку накопленного события и сохранность аккаунта после перезапуска. Он отказывается работать с другим Compose-проектом или рабочей БД. При аварийном завершении смотрите сообщения о восстановлении и `docker compose ... start kafka`.

На 31.10.2026 `npm audit --omit=dev`: frontend — 0 предупреждений; backend — 0 critical/high, 8 moderate в Nest 9/UUID. Обновление этих major-версий остаётся отдельной задачей. Runtime-образ не содержит TypeScript, Jest, ts-node и Nest CLI.

## Health checks и Kafka

Frontend: `/health/live`. Backend: `/health/live` отвечает при живом процессе; `/health/ready` проверяет прикладную таблицу SQLite и доступность Kafka topic, максимум 2 секунды на зависимость. При отказе возвращается 503 без адресов, исключений и секретов. Через сайт API доступен по `/api/health/ready`. Compose использует readiness для запуска зависимых контейнеров. Статус unhealthy виден в `docker compose ps`; сам Docker не перезапускает контейнер только из-за unhealthy.

Регистрация и изменение публичного профиля атомарно сохраняют данные и событие в outbox. Worker публикует в совместимую тему `flowing.user.registered.v1`, ждёт подтверждения Kafka и повторяет попытки с задержкой. Событие содержит версию и публичные поля, без email, пароля и JWT. Доставка **at-least-once**: consumer атомарно сохраняет inbox и обновляет каталог `/creators`, отбрасывает дубли и устаревшие версии. Некорректные сообщения попадают в карантин и не блокируют следующие. Readiness учитывает также подключение consumer. Каталог обновляется с небольшой задержкой; опубликованные outbox/inbox пока сохраняются, политику очистки нужно выбирать отдельно.

## GitHub Actions

На каждый push и pull request запускается `.github/workflows/ci.yml`. Сначала установка по lock-файлам, границы DDD, типы, сборки, unit/API-тесты и миграция заполненной старой БД. Затем отдельный Docker-стек, повторный seed, Chromium desktop/mobile, реальная доставка Kafka, отказ БД/брокера и восстановление. После их успеха — Kubernetes smoke с проверкой PVC и замены pod. Логи, JSON-отчёты, Playwright HTML, screenshots и traces доступны во вкладке **Actions → запуск → Artifacts** (7 дней). CI удаляет только свои временные тома. В настройках защиты `main` включите обязательность всех трёх проверок перед merge: `checks`, `browser-and-resilience` и Kubernetes smoke.

## Сервер

Для проверяемого локального Kubernetes: `node scripts/k8s.mjs start`, затем `node scripts/k8s.mjs test`. Нужны Docker 28+, kubectl и Node 22; создаётся отдельный kind-кластер. [Манифесты, команды и ограничения Kubernetes](k8s/README.md). CI запускает этот smoke после основных проверок приложения.

Автоматического деплоя и подключённого сервера в репозитории нет. На сервере с Docker/Compose клонируйте **коммит с успешным CI**, выполните локальные команды запуска выше. Добавьте HTTPS reverse proxy перед `127.0.0.1:3000`, настройте домен, резервное копирование SQLite/загрузок и мониторинг health. Секрет `.env` создавайте на сервере; не копируйте тестовые пароли и данные. Для восстановления БД проверяйте резервную копию, не запускайте reset миграций.

Compose — конфигурация одного сервера, не отказоустойчивый кластер: один Kafka broker, SQLite и локальные тома. Для нескольких экземпляров потребуется миграция СУБД и outbox-worker coordination; для Kafka HA — несколько брокеров, replication и TLS/SASL. Наружу Kafka и backend в обычном Compose не опубликованы. Приложение ещё использует часть устаревших зависимостей; это подготовленный и проверяемый запуск, не полный аудит безопасности. Ранее отслеживаемые `.env`/БД удалены из текущего дерева, но остаются в истории Git: ранее использовавшиеся реальные секреты необходимо заменить.

## Релизы

[Изменения и запуск 0.1.0](docs/releases/v0.1.0.md) · [Скачать архив и SHA256SUMS](https://github.com/Nastoiker/flowing-short/releases). Перед распаковкой выполните `sha256sum -c SHA256SUMS` в папке с обоими файлами.

[Резервные копии, восстановление и доставка в Kubernetes](k8s/recovery/README.md)
