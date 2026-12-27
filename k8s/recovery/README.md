# Восстановление short

Выполняйте из корня проекта в Bash. Установите обычный стек в namespace flowing-short. Проверьте текущий контекст, StorageClass, квоты и размещение томов ReadWriteOnce на одном узле. Для нескольких узлов заранее настройте совместное размещение или подходящее хранилище.

Онлайн-копия SQLite проходит integrity_check и foreign_key_check. Kafka и смещения потребителей требуют отдельного плана восстановления и сверки событий. Вне kind замените flowing-short-backend:k8s в задачах на доступный образ с node:sqlite и Bash. В архив попадают локальные uploads. Для согласованного снимка остановите запись на время копирования. Восстановление на произвольную секунду не поддерживается.

## Снимок и контроль

```bash
ctx=$(kubectl config current-context)
echo "$ctx"
k() { kubectl --context "$ctx" -n flowing-short "$@"; }
k apply -k k8s/recovery
job=manual-$(date +%s)
k create job "$job" --from=cronjob/verified-backup
k wait --for=condition=complete "job/$job" --timeout=2700s
k logs "job/$job"
id=$(k logs "job/$job" | awk '/^BACKUP_OK / {print $2}')
bash k8s/recovery/restore-local.sh "$ctx" "$id"
```

Ежедневно в 02:17 UTC задача проверяет SHA-256 и пробное восстановление до публикации. Хранятся семь последних снимков. Заложите место для восьмого снимка на PVC recovery-vault (36 GiB), проверки в emptyDir и роста данных. Настройте шифрование дисков и контроль заполнения. После аварийного прерывания проверьте незавершённые каталоги .pending-* под блокировкой. При сбое смотрите k describe job и k logs job/ИМЯ --all-containers.

## Вторая копия

Инициализируйте отдельный внешний репозиторий Restic через restic init по HTTPS. Сохраните пароль в независимом хранилище. Через менеджер секретов создайте Secret offsite с RESTIC_REPOSITORY и RESTIC_PASSWORD, для S3 также AWS_ACCESS_KEY_ID и AWS_SECRET_ACCESS_KEY. Ограничьте доступ, настройте независимую защиту от удаления и обслуживание restic check, forget и prune согласно сроку хранения.

```bash
k apply -f k8s/recovery/offsite.yaml
k get cronjobs
node k8s/recovery/health.mjs "$ctx" --offsite
```

В 03:25 UTC задача выгружает свежий снимок, скачивает его с проверкой и выводит OFFSITE_OK с ID. Сохраните ID вне кластера. Команда health проверяет плановые запуски, до первого успеха возвращает ошибку. Без второй копии опустите --offsite. Для Prometheus Operator с kube-state-metrics примените alerts.yaml, проверьте селектор правил и маршрут Alertmanager.

## Авария

В чистом namespace с ConfigMap recovery-script, доступом к образам и Secret offsite выполните `bash k8s/recovery/restore-offsite.sh "$ctx" "$id"` с ID из OFFSITE_OK. Исходный том не требуется. Оба сценария оставляют новый PVC с именем Restore target и каталогами /result/data/k8s-demo.db и /result/uploads. Проверьте RESTORE_OK, подключите том только для чтения к проверочному поду, сверьте бизнес-записи и файлы. Перед переключением остановите запись, согласуйте состояние очередей и проверьте приложение на копии. Сохраните старые тома для возврата. После приёмки удалите только созданные проверочные Job и PVC по записанным именам.

## Доставка интерфейса

В GitHub Actions вручную запустите Deploy stateless UI из main. Сначала проходит CI, затем собирается образ linux/amd64 в GHCR. В production запускается обновление по digest. При ошибке rollout или проверки через Service сценарий возвращает предыдущий образ, если активным остался его кандидат. Сбой остаётся красным в Actions. При отмене workflow проверьте состояние Deployment вручную. Миграции и данные остаются под управлением оператора.

До включения задайте переменную репозитория K8S_CD_ENABLED=true. В окружении production настройте согласование, ограничение на main, переменную KUBE_CONTEXT и секрет KUBE_CONFIG_B64 с самодостаточным kubeconfig в base64. Используйте отдельную учётную запись с доступом к нужному Deployment (get/list/watch/patch) и services/proxy (get) в целевом namespace. Runner должен видеть API кластера. Заранее создайте Deployment, настройте доступ к GHCR, imagePullPolicy IfNotPresent или Always и стратегию RollingUpdate с maxUnavailable 0. Для отката сохраните предыдущий образ в реестре.
