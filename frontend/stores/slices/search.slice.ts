import type { IMusic } from "@/types/Music.interface"
import type { IUser } from "@/types/User.interface"
import type { IVideo } from "@/types/Video.interface"
import { videoHostingApi } from "./api"

export type Results = {
  videos: IVideo[]
  tags: IVideo[]
  channels: IUser[]
  musics: IMusic[]
}

export type Section = keyof Results
export const pageSize = 12
export const maxOffset = 10000

function identified(value: unknown): value is { id: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    !!value.id
  )
}

function validPage(page: Results) {
  return (
    Array.isArray(page?.videos) &&
    Array.isArray(page.tags) &&
    Array.isArray(page.channels) &&
    Array.isArray(page.musics) &&
    [...page.videos, ...page.tags].every(
      (video) =>
        identified(video) &&
        identified(video.authorVideo) &&
        typeof video.authorVideo.login === "string" &&
        (video.tag == null ||
          (Array.isArray(video.tag) &&
            video.tag.every((row) => typeof row?.tag?.name === "string")))
    ) &&
    page.channels.every(
      (channel) => identified(channel) && typeof channel.login === "string"
    ) &&
    page.musics.every(
      (track) =>
        identified(track) &&
        identified(track.user) &&
        Array.isArray(track.videos)
    )
  )
}

export const { useSearchQuery } = videoHostingApi.injectEndpoints({
  endpoints: (builder) => ({
    // Each offset returns all four sections, so switching sections can reuse the same request.
    search: builder.query<Results, { term: string; offset: number }>({
      async queryFn({ term, offset }, _api, _options, fetch) {
        const response = await fetch({
          url: "found/:" + encodeURIComponent(term),
          // One lookahead item distinguishes an exact page from a longer list.
          params: { limit: pageSize + 1, offset },
          timeout: 10000,
        })
        if (response.error) return { error: response.error }
        const data = response.data as Results
        return validPage(data)
          ? { data }
          : {
              error: {
                status: "CUSTOM_ERROR",
                error: "Invalid search results",
              },
            }
      },
    }),
  }),
})
