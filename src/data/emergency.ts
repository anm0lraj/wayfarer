export interface EmergencyContact {
  label: string
  /** Dial string, digits only. */
  number: string
}

export interface EmergencyInfo {
  country: string
  contacts: EmergencyContact[]
  notes: string[]
}

/**
 * Static emergency numbers, bundled with the app so they work with no connection. Keyed by destination
 * country. Always shown with a reminder to verify, since numbers can change.
 */
const BY_COUNTRY: Record<string, EmergencyInfo> = {
  India: {
    country: 'India',
    contacts: [
      { label: 'All emergencies', number: '112' },
      { label: 'Police', number: '100' },
      { label: 'Ambulance', number: '108' },
      { label: 'Fire', number: '101' },
      { label: 'Women’s helpline', number: '1091' },
      { label: 'Tourist helpline (24 hours, many languages)', number: '1363' },
    ],
    notes: [
      'Keep a photo of your ID on your phone and a paper copy in your hotel.',
      'Check your travel insurance helpline number and policy number before you leave.',
      'Share your live location with someone you trust on long drives and treks.',
    ],
  },
}

const FALLBACK: EmergencyInfo = {
  country: 'Local',
  contacts: [{ label: 'General emergency', number: '112' }],
  notes: [
    '112 works in many countries, but not all. Look up the local numbers before you travel.',
    'Keep your insurance helpline and your embassy’s contact details saved offline.',
  ],
}

export const emergencyInfoFor = (country: string | undefined): EmergencyInfo => (country && BY_COUNTRY[country]) || FALLBACK
