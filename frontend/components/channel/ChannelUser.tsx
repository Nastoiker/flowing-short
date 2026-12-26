import { useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { api_url } from "@/domen.api"
import {
  useFollowChannelMutation,
  useUnfollowChannelMutation,
} from "@/stores/slices/user.api"

import type { IUser } from "@/types/User.interface"
import { Button } from "@/components/ui/button"

type Props = { channel: IUser; user?: IUser }

export function ChannelUser({ channel, user }: Props) {
  const [follow, followState] = useFollowChannelMutation({
    fixedCacheKey: channel.id,
  })
  const [unfollow, unfollowState] = useUnfollowChannelMutation({
    fixedCacheKey: channel.id,
  })
  const [failed, setFailed] = useState(false)
  const followingId = user?.folowing?.find(
    (item) => item.authorId === channel.id
  )?.id
  const busy = followState.isLoading || unfollowState.isLoading

  async function toggleFollow() {
    setFailed(false)
    try {
      if (followingId)
        await unfollow({ id: followingId, authorId: channel.id }).unwrap()
      else await follow({ authorId: channel.id }).unwrap()
    } catch {
      setFailed(true)
    }
  }

  return (
    <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <Link
        href={"/channel/" + channel.id}
        className="flex min-w-0 items-center gap-3"
      >
        {channel.avatar ? (
          <Image
            unoptimized
            alt=""
            width={48}
            height={48}
            loading="lazy"
            src={api_url + "/user" + channel.avatar}
            className="h-12 w-12 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky-100 font-semibold text-sky-700"
          >
            {channel.login.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate font-semibold">{channel.login}</span>
          <span className="block text-sm text-muted-foreground">
            Подписчиков {channel.subscribers_count ?? 0}
          </span>
        </span>
      </Link>
      {!user ? (
        <Link
          className="rounded-full bg-secondary px-3 py-2 text-sm"
          href="/authorization"
        >
          Подписаться
        </Link>
      ) : (
        user.id !== channel.id && (
          <Button disabled={busy} onClick={toggleFollow}>
            {followingId ? "Отписаться" : "Подписаться"}
          </Button>
        )
      )}
      {failed && (
        <p role="alert" className="w-full text-sm text-destructive">
          Не удалось изменить подписку. Попробуйте ещё раз.
        </p>
      )}
    </article>
  )
}
