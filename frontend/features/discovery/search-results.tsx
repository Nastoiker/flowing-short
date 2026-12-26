"use client"

import { useState } from "react"
import { useCurrentUser } from "@/features/auth/use-current-user"
import { FeedList } from "@/features/video-feed/feed-list"
import {
  maxOffset,
  pageSize,
  useSearchQuery,
  type Results,
  type Section,
} from "@/stores/slices/search.slice"

import { LayoutChannels } from "@/components/Layout.channel"
import { LayoutMusic } from "@/components/Layout.music"
import { LayoutFounded } from "@/components/layout/layout.founded"
import { Button } from "@/components/ui/button"

type Pages = {
  [K in Section]: { offset: number; previous: Results[K] }
}

function initialPages(): Pages {
  return {
    videos: { offset: 0, previous: [] },
    tags: { offset: 0, previous: [] },
    channels: { offset: 0, previous: [] },
    musics: { offset: 0, previous: [] },
  }
}

function join<T extends { id: string }>(previous: T[], current: T[] = []) {
  const items = [...previous, ...current.slice(0, pageSize)]
  return [...new Map(items.map((item) => [item.id, item])).values()]
}

export function SearchResults({ term }: { term: string }) {
  const [active, setActive] = useState<Section>("videos")
  const [pages, setPages] = useState(initialPages)
  const { offset } = pages[active]
  const { currentData, isFetching, error, refetch } = useSearchQuery({
    term,
    offset,
  })
  const { data: user } = useCurrentUser()

  const visible: { [K in Section]: { kind: K; items: Results[K] } }[Section] =
    active === "channels"
      ? {
          kind: active,
          items: join(pages.channels.previous, currentData?.channels),
        }
      : active === "musics"
      ? {
          kind: active,
          items: join(pages.musics.previous, currentData?.musics),
        }
      : {
          kind: active,
          items: join(pages[active].previous, currentData?.[active]),
        }
  const hasMore = currentData?.[active].length > pageSize
  const nextOffset = offset + pageSize
  function loadMore() {
    // Offsets always count raw server rows, even if an item moved between pages.
    setPages({
      ...pages,
      [active]: { previous: visible.items, offset: nextOffset },
    })
  }

  return (
    <main className="mx-auto max-w-5xl">
      <h1 className="break-words text-3xl font-bold tracking-tight">
        Поиск «{term}»
      </h1>
      <LayoutFounded active={active} onChange={setActive} />
      {visible.items.length > 0 ? (
        <div key={active}>
          {visible.kind === "channels" && (
            <LayoutChannels channels={visible.items} />
          )}
          {visible.kind === "musics" && (
            <LayoutMusic musics={visible.items} user={user} />
          )}
          {(visible.kind === "videos" || visible.kind === "tags") && (
            <FeedList videos={visible.items} user={user} sortable={false} />
          )}
        </div>
      ) : (
        currentData && (
          <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            В этом разделе ничего не найдено. Выберите другой раздел или
            измените запрос.
          </p>
        )
      )}
      <div className="mt-6 space-y-3 text-center">
        {isFetching ? (
          <p role="status">Загрузка результатов…</p>
        ) : error ? (
          <>
            <p role="alert">
              {offset
                ? "Не удалось загрузить следующую страницу."
                : "Не удалось выполнить поиск."}
            </p>
            <Button variant="outline" onClick={() => refetch()}>
              Повторить загрузку
            </Button>
          </>
        ) : (
          hasMore &&
          (nextOffset > maxOffset ? (
            <p role="status">Достигнут предел выдачи. Уточните запрос.</p>
          ) : (
            <Button variant="outline" onClick={loadMore}>
              Показать ещё
            </Button>
          ))
        )}
      </div>
    </main>
  )
}
