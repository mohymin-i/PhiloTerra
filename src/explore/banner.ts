import { create } from 'zustand'

/** What the view just jumped to, shown above the map for a while. */
interface Banner {
  title: string
  /** What happened there, for a moment the visitor didn't pick by its description. */
  blurb?: string
}

export const useBanner = create<{
  banner: Banner | null
  show: (banner: Banner) => void
  clear: () => void
}>()((set) => ({
  banner: null,
  show: (banner) => set({ banner }),
  clear: () => set({ banner: null }),
}))
