import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** Opens the Select labelled `label` (optionally inside `scope`) and picks the option named `option`. */
export async function chooseOption(label: string | RegExp, option: string | RegExp, scope: HTMLElement = document.body) {
  await userEvent.click(await within(scope).findByRole('combobox', { name: label }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

/** Opens the DateField labelled `label`, moves to the month of `iso` (yyyy-mm-dd) and picks that day. */
export async function pickDate(label: string, iso: string, scope: HTMLElement = document.body) {
  const trigger = within(scope).getAllByRole('button').find((b) => b.getAttribute('aria-labelledby')?.split(' ').some((id) => document.getElementById(id)?.textContent === label))
  if (!trigger) throw new Error(`No date field labelled “${label}”`)
  await userEvent.click(trigger)
  const pop = await screen.findByRole('dialog', { name: `Choose ${label.toLowerCase()}` })
  const target = iso.slice(0, 7)
  for (let i = 0; i < 120; i++) {
    // The 15th cell is always inside the month the grid shows.
    const shown = pop.querySelectorAll('[data-date]')[14]?.getAttribute('data-date')?.slice(0, 7) ?? ''
    if (shown === target) {
      await userEvent.click(pop.querySelector<HTMLButtonElement>(`[data-date="${iso}"]`)!)
      return
    }
    await userEvent.click(within(pop).getByRole('button', { name: target > shown ? 'Next month' : 'Previous month' }))
  }
  throw new Error(`Could not reach ${iso}`)
}
