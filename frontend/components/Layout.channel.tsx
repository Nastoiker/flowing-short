"use client"

import { useCurrentUser } from "@/features/auth/use-current-user"

import type { IUser } from "@/types/User.interface"
import { ChannelUser } from "@/components/channel/ChannelUser"

export function LayoutChannels({ channels }: { channels: IUser[] }) {
  const { data: user } = useCurrentUser()
  return (
    <div className="space-y-4">
      {channels.map((channel) => (
        <ChannelUser key={channel.id} user={user} channel={channel} />
      ))}
    </div>
  )
}
