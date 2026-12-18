// Setup checklist of EXISTING safety tools. Porchlight works with these
// instead of rebuilding them. Links go to official pages only; see SOURCES.md.

export interface ChecklistItem {
  id: string
  title: string
  how: string
  links: { label: string; url: string }[]
}

export const CHECKLIST: ChecklistItem[] = [
  {
    id: 'sos',
    title: 'Turn on Emergency SOS on the phone',
    how: 'Both iPhone and Android can call 911 from the side or power button. Practice it once so it is familiar.',
    links: [
      { label: 'iPhone (Apple)', url: 'https://support.apple.com/102262' },
      { label: 'Android (Google)', url: 'https://support.google.com/android/answer/9319337' },
    ],
  },
  {
    id: 'medical_id',
    title: 'Set up Medical ID / emergency info',
    how: 'Add conditions, medical equipment, and emergency contacts. On iPhone, turn on "Share During Emergency Call" so it goes to 911 when you call (U.S.).',
    links: [
      { label: 'iPhone Medical ID (Apple)', url: 'https://support.apple.com/105072' },
      { label: 'Android emergency info (Google)', url: 'https://support.google.com/android/answer/9319337' },
    ],
  },
  {
    id: 'smart911',
    title: 'Create a Smart911 profile, if your area uses it',
    how: 'At participating 911 centers, call takers see the profile when you call. Check whether your county participates.',
    links: [{ label: 'Smart911', url: 'https://www.smart911.com/' }],
  },
  {
    id: 'utility',
    title: "Tell your electric company about the medical equipment",
    how: "In Michigan this is the Medical Certification Form (signed by a doctor). It protects against shutoffs. It does NOT guarantee your power comes back first, so you still need a backup plan.",
    links: [{ label: 'Michigan Public Service Commission', url: 'https://www.michigan.gov/documents/mpsc/Critical_Care_2018_Final_628072_7.pdf' }],
  },
  {
    id: 'plan',
    title: 'Make a power-outage plan with the doctor or equipment supplier',
    how: 'Ask how long each battery and cylinder lasts at the prescribed setting, and what to do if backup runs low. Enter those numbers in Setup.',
    links: [{ label: 'Ready.gov: Power outages', url: 'https://www.ready.gov/power-outages' }],
  },
  {
    id: 'charged',
    title: 'Keep backup batteries charged and check cylinder levels before storms',
    how: 'Charge phones, device batteries, and power banks when a storm is forecast.',
    links: [{ label: 'CDC: Prepare for power outages', url: 'https://blogs.cdc.gov/publichealthmatters/2022/10/power-prep' }],
  },
  {
    id: 'co_alarm',
    title: 'Battery-powered carbon monoxide alarm',
    how: 'Outages bring generators, grills, and space heaters, which can produce carbon monoxide. Use a CO alarm with a battery.',
    links: [{ label: 'CDC: Carbon monoxide', url: 'https://www.cdc.gov/carbon-monoxide/' }],
  },
  {
    id: 'alarm',
    title: 'Set a repeating phone alarm for check-ins',
    how: "Porchlight is a web app, so it can't reliably wake the phone to remind you. A normal phone alarm at the check-in interval works even with no signal.",
    links: [],
  },
]
