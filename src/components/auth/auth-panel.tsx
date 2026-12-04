import type { ReactNode } from 'react'

export function AuthPanel({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <section>
      <h1 className="text-[28px] leading-tight">{title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{lead}</p>
      <div className="mt-8">{children}</div>
    </section>
  )
}
