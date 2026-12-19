import { useTurns } from "./sections"
import { useStore } from "./store"

/** "Search for Salt & Sugar", one word after the other. The words come from the admin's settings. */
export default function SearchHint() {
  const { settings } = useStore()
  const word = useTurns(settings?.searchHints, 2.5)
  return <span className="flex min-w-0 gap-1">{word ? "Search for" : "Search groceries"}{word && <span key={word} className="animate-rise-in truncate text-[#8C6914]">{word}</span>}</span>
}
