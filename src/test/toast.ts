import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect } from 'vitest'

/**
 * Clicks a toast's action button once Radix has made the toast region clickable (one effect after the toast appears).
 * Pass `scope` (e.g. the toast's `li`) when more than one toast offers the same action.
 */
export async function clickToastAction(name: string | RegExp = 'Undo', scope?: HTMLElement) {
  const button = await (scope ? within(scope) : screen).findByRole('button', { name })
  await waitFor(() => expect(button.closest('[role=region]')).not.toHaveStyle({ pointerEvents: 'none' }))
  await userEvent.click(button)
}
