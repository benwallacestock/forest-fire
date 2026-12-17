import '@testing-library/jest-dom'

// Newer Node versions define their own `localStorage` global, which is unusable without a file to back it
// and hides jsdom's. Tests get a plain in-memory one instead.
if (typeof globalThis.localStorage?.clear !== 'function') {
  const data = new Map<string, string>()
  const store: Storage = {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => {
      data.delete(k)
    },
    setItem: (k, v) => {
      data.set(k, String(v))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
}
