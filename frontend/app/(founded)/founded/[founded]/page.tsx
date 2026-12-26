import { SearchResults } from "@/features/discovery/search-results"

export default async function SearchPage({
  params,
}: {
  params: Promise<{ founded: string }>
}) {
  const { founded } = await params
  let term: string
  try {
    term = decodeURIComponent(founded).trim()
  } catch {
    return <main>Некорректный адрес поиска. Введите запрос заново.</main>
  }
  if (!term) return <main>Введите запрос в строке поиска.</main>
  return <SearchResults key={term} term={term} />
}
