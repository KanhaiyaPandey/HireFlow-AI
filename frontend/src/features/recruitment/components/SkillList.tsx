import { cn } from '@/lib/utils'

/** Read-only skill chips: required skills in the accent tint, nice-to-haves neutral. */
export function SkillList({ label, skills, tone }: { label: string; skills: string[]; tone: 'required' | 'preferred' }) {
  return (
    <div>
      <h3 className="text-[13px] text-muted-foreground">{label}</h3>
      <ul aria-label={label} className="mt-2 flex flex-wrap gap-1.5">
        {skills.map((skill) => (
          <li
            key={skill}
            className={cn(
              'inline-flex h-7 items-center rounded-md px-2.5 text-[13px] font-medium',
              tone === 'required' ? 'bg-accent text-accent-foreground' : 'bg-muted text-foreground',
            )}
          >
            {skill}
          </li>
        ))}
      </ul>
    </div>
  )
}
