import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { TagInput } from './TagInput'

function Harness({ initial = [], max }: { initial?: string[]; max?: number }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <TagInput value={value} onChange={setValue} max={max} placeholder="Add a skill" aria-describedby="x" />
      <output data-testid="value">{JSON.stringify(value)}</output>
    </>
  )
}

const value = () => JSON.parse(screen.getByTestId('value').textContent ?? '[]')

describe('TagInput', () => {
  it('adds on Enter, comma and blur, trimming and ignoring blanks and case-insensitive duplicates', async () => {
    render(<Harness />)
    const input = screen.getByPlaceholderText('Add a skill')

    await userEvent.type(input, ' Java {Enter}Spring Boot,   ,java{Enter}')
    expect(value()).toEqual(['Java', 'Spring Boot'])

    await userEvent.type(input, 'Kafka')
    await userEvent.tab()
    expect(value()).toEqual(['Java', 'Spring Boot', 'Kafka'])
  })

  it('removes with the chip button or Backspace on an empty field', async () => {
    render(<Harness initial={['Java', 'Kafka', 'SQL']} />)

    await userEvent.click(screen.getByRole('button', { name: 'Remove Kafka' }))
    expect(value()).toEqual(['Java', 'SQL'])

    await userEvent.type(screen.getByRole('textbox'), '{Backspace}')
    expect(value()).toEqual(['Java'])
  })

  it('stops at the maximum', async () => {
    render(<Harness initial={['A', 'B']} max={2} />)
    expect(screen.getByRole('textbox')).toBeDisabled()
    expect(screen.getByPlaceholderText('Up to 2')).toBeInTheDocument()
  })
})
