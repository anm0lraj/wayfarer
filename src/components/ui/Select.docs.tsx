import { useState } from 'react'
import { Select } from './Select'
import { Cell } from '@/features/design-system/Cell'
import { defineDoc, part } from '@/features/design-system/doc'

const DAYS = [1, 2, 3, 4, 5].map((n) => ({ value: `d${n}`, label: `Day ${n}` }))
const STOPS = [
  { value: 'a', label: '09:00 · Breakfast at the shack', group: 'Day 1' },
  { value: 'b', label: '11:00 · Fort Aguada', group: 'Day 1' },
  { value: 'c', label: '10:00 · Old Goa churches', group: 'Day 2' },
]

function DayPicker() {
  const [day, setDay] = useState('d2')
  return <Select label="Add to day" value={day} onValueChange={setDay} options={DAYS} />
}

export default defineDoc({
  id: 'select',
  title: 'Select',
  group: 'inputs',
  source: 'src/components/ui/Select.tsx',
  summary: 'A styled dropdown (Radix Select) in place of the browser’s own list, so the open list matches the app in both themes. Options can be grouped, and an inline form puts a short label beside the field for toolbars.',
  parts: [
    part('Select', Select, {
      props: {
        label: { type: 'string', required: true, description: 'Visible label (or screen-reader only with `hideLabel`).' },
        value: { type: 'string', required: true, description: 'The chosen option’s value. "" is a real value too (e.g. “None”).' },
        onValueChange: { type: '(value: string) => void', required: true, description: 'Called with the picked value.' },
        options: { type: 'SelectOption[]', required: true, description: '`{ value, label, disabled?, group? }`. Consecutive options with the same `group` are shown under that heading.' },
        placeholder: { type: 'string', required: false, description: 'Shown when `value` matches no option. Default “Choose…”.' },
        hint: { type: 'string', required: false, description: 'Help text under the field.' },
        error: { type: 'string', required: false, description: 'Error text under the field; marks it invalid.' },
        hideLabel: { type: 'boolean', required: false, description: 'Keep the label for screen readers only.' },
        disabled: { type: 'boolean', required: false, description: 'Not interactive.' },
        id: { type: 'string', required: false, description: 'Id for the trigger button.' },
        name: { type: 'string', required: false, description: 'Form field name.' },
        className: { type: 'string', required: false, description: 'Extra classes for the trigger.' },
        inline: { type: 'boolean', required: false, description: 'Label beside a compact field (toolbars: “Sort”, “Add to”).' },
      },
    }),
  ],
  examples: [
    { id: 'select-live', title: 'Interactive', render: () => <DayPicker /> },
    {
      id: 'select-states',
      title: 'States',
      stack: true,
      render: () => (
        <>
          <Cell label="placeholder, grouped options" wide><Select label="From stop" value="" placeholder="Choose a stop" options={STOPS} onValueChange={() => {}} /></Cell>
          <Cell label="inline" wide><Select inline label="Sort" value="price" options={[{ value: 'price', label: 'Lowest price' }, { value: 'rating', label: 'Top rated' }]} onValueChange={() => {}} /></Cell>
          <Cell label="error" wide><Select label="Category" value="" error="Choose a category." options={DAYS} onValueChange={() => {}} /></Cell>
          <Cell label="disabled" wide><Select label="Day" value="d1" disabled options={DAYS} onValueChange={() => {}} /></Cell>
        </>
      ),
    },
  ],
  a11y: {
    keyboard: [['Enter / Space / ↓', 'Open the list'], ['↑ ↓ Home End', 'Move through options'], ['Typing', 'Jump to the option starting with those letters'], ['Enter', 'Pick'], ['Esc', 'Close without changing']],
    aria: ['Trigger is a combobox labelled by the visible label', 'The list is a listbox; groups are labelled', 'Error text is linked with aria-describedby'],
    announces: 'The chosen option when it changes.',
    pointer: 'Trigger is at least 44 px high; options are 44 px rows.',
  },
  guidance: {
    do: ['Use for 5+ choices or long labels; for 2–4 short choices use Chips or radio OptionCards.'],
    dont: ['Don’t put a native <select> in a screen: its open list can’t be styled.'],
  },
})
