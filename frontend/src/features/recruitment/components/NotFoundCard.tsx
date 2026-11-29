import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'

/**
 * A record that doesn't exist *or belongs to another company*: the API answers 404 for both
 * (CLAUDE.md rule 1), so the page can't tell them apart either.
 */
export function NotFoundCard({ icon, title, back }: { icon: LucideIcon; title: string; back: { to: string; label: string } }) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <EmptyState
        icon={icon}
        title={title}
        description="It may have been deleted, or the link belongs to another company."
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={back.to}>{back.label}</Link>
          </Button>
        }
      />
    </div>
  )
}
