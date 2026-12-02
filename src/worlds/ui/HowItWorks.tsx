import { MODELS } from '../models'

/** The models behind a world and where their numbers come from. */
export function HowItWorks({ onClose }: { onClose: () => void }) {
  return (
    <aside className="world-about panel" aria-label="How this world works">
      <header>
        <h3>How this works</h3>
        <button aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      <p className="muted small">
        Every number comes from measurements of the Earth or published models of how planets work.
      </p>
      {MODELS.map((m) => (
        <section key={m.title}>
          <h4>{m.title}</h4>
          <p className="small">{m.text}</p>
          <p className="muted small">{m.sources.join(' · ')}</p>
        </section>
      ))}
    </aside>
  )
}
