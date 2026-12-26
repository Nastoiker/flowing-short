import { useState } from "react"
import { useAppDispatch, useAppSelector } from "@/stores"
import { getFirstCategory } from "@/stores/slices/category.slice"
import { useDeleteFirstCategoryMutation, useDeleteSecondCategoryMutation } from "@/stores/slices/admin.api"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"

export function DeleteCategoryForm({ level }: { level: "first" | "second" }) {
  const dispatch = useAppDispatch()
  const categories = useAppSelector(state => state.category.category)
  const isFirst = level === "first"
  const choices = isFirst ? categories : categories.flatMap(item => item.secondLevelCategory)
  const [id, setId] = useState("")
  const [removeFirst, first] = useDeleteFirstCategoryMutation()
  const [removeSecond, second] = useDeleteSecondCategoryMutation()
  const mutation = isFirst ? first : second
  const status = mutation.error && "status" in mutation.error ? mutation.error.status : null
  const label = isFirst ? "Категория" : "Подкатегория"

  return (
    <form onSubmit={async event => {
      event.preventDefault()
      if (!id || mutation.isLoading) return
      const result = await (isFirst ? removeFirst({ id }) : removeSecond(id))
      if ("data" in result) {
        setId("")
        dispatch(getFirstCategory())
      }
    }}>
      <Select value={id} disabled={mutation.isLoading} onValueChange={value => {
        setId(value)
        mutation.reset()
      }}>
        <SelectTrigger aria-label={label} className="w-[180px]">
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent>
          {choices.map(category => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button type="submit" disabled={!id || mutation.isLoading}>
        {isFirst ? "Удалить категорию" : "Удалить подкатегорию"}
      </Button>
      {mutation.isSuccess && <p role="status">{label} удалена</p>}
      {mutation.isError && <p role="alert">
        {status === 409
          ? isFirst ? "Сначала перенесите подкатегории." : "Сначала перенесите видео."
          : status === 404 ? "Запись не найдена. Обновите страницу." : "Не удалось удалить запись."}
      </p>}
    </form>
  )
}
