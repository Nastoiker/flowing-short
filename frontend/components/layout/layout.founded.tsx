import type { Section } from "@/stores/slices/search.slice"

import { cn } from "@/lib/utils"

const labels: Record<Section, string> = {
  videos: "Видео",
  channels: "Каналы",
  tags: "Теги",
  musics: "Музыка",
}

type Props = { active: Section; onChange: (value: Section) => void }

export function LayoutFounded({ active, onChange }: Props) {
  return (
    <div
      role="group"
      aria-label="Раздел поиска"
      className="my-5 flex flex-wrap gap-2"
    >
      {(Object.keys(labels) as Section[]).map((section) => (
        <button
          key={section}
          type="button"
          aria-pressed={section === active}
          onClick={() => onChange(section)}
          className={cn(
            "rounded-full border px-4 py-2 text-sm font-medium hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500",
            section === active &&
              "bg-primary text-primary-foreground hover:bg-primary"
          )}
        >
          {labels[section]}
        </button>
      ))}
    </div>
  )
}
