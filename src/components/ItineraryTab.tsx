import { useEffect, useMemo, useRef, useState } from 'react'
import type { DestinationPack } from '../types/destination'
import { itemKey, selectItinerary, slotEntries } from '../lib/itinerary'
import { TIER_LABEL } from '../lib/labels'
import { loadChecked, loadNotes, saveChecked, saveNotes } from '../lib/storage'
import { Card, SectionTitle, Tag, VerifiedPill } from './ui'

const SLOT_LABEL = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' } as const

export function ItineraryTab({
  pack,
  days,
  onOpen,
  onGoToMap,
}: {
  pack: DestinationPack
  days: number
  onOpen: (id: string) => void
  onGoToMap: () => void
}) {
  const plan = useMemo(() => selectItinerary(pack.itinerary.blocks, days), [pack, days])
  const [checked, setChecked] = useState(() => loadChecked(pack.slug, days))
  const [notes, setNotes] = useState(() => loadNotes(pack.slug))
  const saveTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(saveTimer.current), [])

  const names = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of pack.places) m.set(p.id, p.name)
    for (const h of pack.hotels) m.set(h.id, h.name)
    return m
  }, [pack])

  const toggle = (key: string) => {
    const next = { ...checked, [key]: !checked[key] }
    setChecked(next)
    saveChecked(pack.slug, days, next)
  }

  const allKeys = plan.flatMap((d) => (d.block ? slotEntries(d.block).flatMap(([slot, items]) => items.map((_, i) => itemKey(d.key, slot, i))) : []))
  const done = allKeys.filter((k) => checked[k]).length

  return (
    <div>
      <SectionTitle kicker={`${days} days · ${done}/${allKeys.length} done`}>Day by day</SectionTitle>
      <ol className="space-y-4">
        {plan.map((d) => (
          <li key={d.key}>
            <Card className={d.flex ? 'border-dashed bg-paper' : ''}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Day {d.day}</div>
                  <h3 className="font-display text-xl leading-tight">{d.title}</h3>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {d.block && <Tag tone={d.block.priority === 'core' ? 'ink' : d.block.priority === 'recommended' ? 'accent' : 'plain'}>{TIER_LABEL[d.block.priority]}</Tag>}
                  {d.block && <VerifiedPill item={d.block} />}
                </div>
              </div>
              {d.flex && (
                <p className="mt-2 text-sm text-ink-2">
                  Unplanned on purpose. Pick something near your Home Base from{' '}
                  <button type="button" className="min-h-11 font-medium text-accent underline" onClick={onGoToMap}>
                    Map &amp; Local
                  </button>
                  .
                </p>
              )}
              {d.block?.summary && <p className="mt-1 text-sm text-muted">{d.block.summary}</p>}
              {d.block &&
                slotEntries(d.block).map(([slot, items]) => (
                  <div key={slot} className="mt-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{SLOT_LABEL[slot]}</div>
                    <ul className="mt-1">
                      {items.map((it, i) => {
                        const key = itemKey(d.key, slot, i)
                        const id = `chk-${key}`
                        return (
                          <li key={key} className="flex items-center gap-2">
                            <label htmlFor={id} className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                              <input
                                id={id}
                                type="checkbox"
                                checked={!!checked[key]}
                                onChange={() => toggle(key)}
                                className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
                              />
                              <span className={`text-[15px] leading-snug ${checked[key] ? 'text-muted line-through' : ''}`}>{it.text}</span>
                            </label>
                            {it.ref && names.has(it.ref) && (
                              <button
                                type="button"
                                onClick={() => onOpen(it.ref!)}
                                className="min-h-11 max-w-[45%] shrink-0 truncate rounded-lg px-2 text-right text-sm text-accent underline decoration-accent/40 underline-offset-2"
                              >
                                {names.get(it.ref)}
                              </button>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
            </Card>
          </li>
        ))}
      </ol>

      <SectionTitle kicker="Saved on this device">Trip notes</SectionTitle>
      <textarea
        value={notes}
        onChange={(e) => {
          const v = e.target.value
          setNotes(v)
          window.clearTimeout(saveTimer.current)
          saveTimer.current = window.setTimeout(() => saveNotes(pack.slug, v), 250)
        }}
        onBlur={() => saveNotes(pack.slug, notes)}
        rows={6}
        placeholder="Booking refs, restaurant confirmations, who you're meeting…"
        aria-label="Trip notes"
        className="w-full rounded-2xl border border-line bg-card p-4 text-[16px] leading-relaxed placeholder:text-muted focus:border-ink focus:outline-none"
      />
    </div>
  )
}
