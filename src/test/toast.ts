import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect } from 'vitest'

/** Clicks a toast's action button once Radix has made the toast region clickable (one effect after the toast appears). */
export async function clickToastAction(name: string | RegExp = 'Undo') {
  const button = await screen.findByRole('button', { name })
  await waitFor(() => expect(button.closest('[role=region]')).not.toHaveStyle({ pointerEvents: 'none' }))
  await userEvent.click(button)
}
