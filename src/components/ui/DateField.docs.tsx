import { useState } from 'react'
import { DateField } from './DateField'
import { Cell } from '@/features/design-system/Cell'
import { defineDoc, part } from '@/features/design-system/doc'

function CheckIn() {
  const [date, setDate] = useState('2026-10-12')
  return <DateField label="Check-in" value={date} min="2026-10-01" onChange={setDate} />
}

export default defineDoc({
  id: 'date-field',
  title: 'DateField',
  group: 'inputs',
  source: 'src/components/ui/DateField.tsx',
  summary: 'One date with a styled calendar popover (Monday first) in place of the browser’s date picker. Dates are ISO yyyy-mm-dd wall-clock dates; days outside `min`/`max` are shown but can’t be picked.',
  parts: [
    part('DateField', DateField, {
      props: {
        label: { type: 'string', required: true, description: 'Visible label.' },
        value: { type: 'string', required: true, description: 'ISO yyyy-mm-dd, or "" when not set.' },
        onChange: { type: '(iso: string) => void', required: true, description: 'Called with the picked day; the calendar closes.' },
        min: { type: 'string', required: false, description: 'Earliest day that can be picked.' },
        max: { type: 'string', required: false, description: 'Latest day that can be picked.' },
        defaultMonth: { type: 'string', required: false, description: 'Month to open on when there is no value (e.g. the check-in month for check-out).' },
        placeholder: { type: 'string', required: false, description: 'Text when empty. Default “Choose a date”.' },
        hint: { type: 'string', required: false, description: 'Help text under the field.' },
        error: { type: 'string', required: false, description: 'Error text; marks the field invalid.' },
        disabled: { type: 'boolean', required: false, description: 'Not interactive.' },
        required: { type: 'boolean', required: false, description: 'Marks the field required.' },
        id: { type: 'string', required: false, description: 'Id for the trigger button.' },
      },
    }),
  ],
  examples: [
    { id: 'date-live', title: 'Interactive', render: () => <CheckIn /> },
    {
      id: 'date-states',
      title: 'States',
      stack: true,
      render: () => (
        <>
          <Cell label="empty" wide><DateField label="Date" value="" onChange={() => {}} /></Cell>
          <Cell label="error" wide><DateField label="Check-out" value="2026-10-10" error="Check-out must be after check-in" onChange={() => {}} /></Cell>
          <Cell label="disabled" wide><DateField label="Date" value="2026-10-12" disabled onChange={() => {}} /></Cell>
        </>
      ),
    },
  ],
  a11y: {
    keyboard: [['Enter / Space', 'Open the calendar on the chosen day'], ['← → ↑ ↓', 'Previous / next day or week'], ['Page Up / Page Down', 'Previous / next month (with Shift: year)'], ['Home / End', 'Start / end of the week'], ['Enter', 'Pick the day'], ['Esc', 'Close; focus returns to the field']],
    aria: ['Trigger is labelled by the label and the current date', 'The calendar is a grid named by its month', 'Each day button’s name is the full date (“Monday, 12 October 2026”); unavailable days are aria-disabled'],
    announces: 'The full date of each day as focus moves.',
    pointer: 'Day cells and month buttons are 44 px.',
  },
  guidance: {
    do: ['Pass `min` so past dates can’t be picked.', 'Use DateRangeField for start + end.'],
    dont: ['Don’t use <input type="date">: its popup is the browser’s own and can’t be styled.'],
  },
})
