import { Card } from '../../components/ui'
import { updateRow } from '../../db/repo'
import type { Household } from '../../lib/types'
import type { ViewCtx } from '../../state/viewContext'
import { CHECKLIST } from './checklistItems'

export function Checklist({ ctx, household }: { ctx: ViewCtx; household: Household }) {
  const done = new Set(household.checklist_done ?? [])
  const toggle = async (id: string) => {
    const next = new Set(done)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    await updateRow<Household>(ctx.db, 'households', household.id, { checklist_done: [...next] })
  }
  return (
    <div className="space-y-3">
      <p className="text-night-200">
        Porchlight doesn't replace these. It covers the hours <em>before</em> you'd call 911. {done.size} of {CHECKLIST.length} done.
      </p>
      {CHECKLIST.map((item) => (
        <Card key={item.id}>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-6 w-6 shrink-0 accent-amber-400"
              checked={done.has(item.id)}
              onChange={() => toggle(item.id)}
            />
            <span>
              <span className="block font-semibold text-night-200">{item.title}</span>
              <span className="mt-1 block text-sm text-night-400">{item.how}</span>
            </span>
          </label>
          {item.links.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-9 text-sm">
              {item.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="text-porch-300 underline">
                  {l.label}
                </a>
              ))}
            </div>
          )}
        </Card>
      ))}
    </div>
  )
}
