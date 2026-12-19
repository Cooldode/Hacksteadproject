import { readFile, readdir, writeFile } from 'node:fs/promises'

const shippedPackages = [
  'react', 'react-dom', 'scheduler', 'dexie', 'dexie-react-hooks', 'leaflet', 'react-leaflet',
  '@react-leaflet/core', '@supabase/supabase-js', '@supabase/auth-js', '@supabase/functions-js',
  '@supabase/postgrest-js', '@supabase/realtime-js', '@supabase/storage-js', '@supabase/phoenix',
  'workbox-core', 'workbox-window', 'workbox-routing', 'workbox-strategies', 'workbox-precaching',
  'workbox-expiration', 'idb', 'tailwindcss', 'tslib',
]

const notices = await Promise.all(shippedPackages.map(async (name) => {
  const root = new URL(`../node_modules/${name}/`, import.meta.url)
  const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
  const files = (await readdir(root)).filter((file) => /^(licen[sc]e|notice|copyright)(\.|$)/i.test(file)).sort()
  if (files.length === 0) throw new Error(`Missing license text for ${name}@${version}`)
  const licenses = await Promise.all(files.map((file) => readFile(new URL(file, root), 'utf8')))
  return `${name}@${version}\n\n${licenses.join('\n\n')}`
}))

await writeFile(new URL('../dist/third-party-notices.txt', import.meta.url), [
  'Porchlight browser build – third-party notices',
  'Maps use OpenStreetMap data and tiles. © OpenStreetMap contributors. https://www.openstreetmap.org/copyright',
  ...notices,
].join('\n\n' + '-'.repeat(70) + '\n\n') + '\n')
