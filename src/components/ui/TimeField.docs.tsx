import { useState } from 'react'
import { TimeField } from './TimeField'
import { Cell } from '@/features/design-system/Cell'
import { defineDoc, part } from '@/features/design-system/doc'

function Start() {
  const [time, setTime] = useState('09:30')
  return <TimeField label="Start time" value={time} onChange={setTime} />
}

export default defineDoc({
  id: 'time-field',
  title: 'TimeField',
  group: 'inputs',
  source: 'src/components/ui/TimeField.tsx',
  summary: 'A 24-hour time you can type (“930”, “6.30 pm”, “1830” all become HH:mm when you leave the field) or pick from a styled list in `step`-minute slots. Replaces the browser’s time input.',
  parts: [
    part('TimeField', TimeField, {
      props: {
        label: { type: 'string', required: true, description: 'Visible label.' },
        value: { type: 'string', required: true, description: '“HH:mm”, or what the person is typing.' },
        onChange: { type: '(value: string) => void', required: true, description: 'Called as they type and with the tidied “HH:mm” on blur or pick.' },
        onBlur: { type: '() => void', required: false, description: 'For React Hook Form’s Controller.' },
        hint: { type: 'string', required: false, description: 'Help text under the field.' },
        error: { type: 'string', required: false, description: 'Error text; marks the field invalid.' },
        step: { type: 'number', required: false, description: 'Minutes between listed times. Default 15.' },
        disabled: { type: 'boolean', required: false, description: 'Not interactive.' },
        id: { type: 'string', required: false, description: 'Id for the text input.' },
        name: { type: 'string', required: false, description: 'Form field name.' },
      },
    }),
  ],
  examples: [
    { id: 'time-live', title: 'Interactive', description: 'Type “6.30 pm” and tab away, or open the list.', render: () => <Start /> },
    {
      id: 'time-states',
      title: 'States',
      stack: true,
      render: () => (
        <>
          <Cell label="error" wide><TimeField label="Start time" value="25:00" error="Use a time like 18:30." onChange={() => {}} /></Cell>
          <Cell label="disabled" wide><TimeField label="Start time" value="09:00" disabled onChange={() => {}} /></Cell>
        </>
      ),
    },
  ],
  a11y: {
    keyboard: [['Typing', 'Any common form; tidied to HH:mm on blur'], ['Tab', 'Text field → list button'], ['↑ ↓ / Page Up Page Down / Home End', 'Move in the list (±1, ±4 slots, ends)'], ['Enter / Space', 'Pick'], ['Esc', 'Close the list']],
    aria: ['A labelled text input with a screen-reader hint “24-hour time, like 18:30”', 'The list button is named “Choose <label> from a list”', 'The list is a listbox; the current time is aria-selected'],
    announces: 'Each time as focus moves in the list.',
    pointer: 'Input and list button are 44 px; list rows 44 px.',
  },
  guidance: {
    do: ['Keep the text input: typing a time is faster than scrolling for most people.'],
    dont: ['Don’t use <input type="time">: its popup is the browser’s own and can’t be styled.'],
  },
})
