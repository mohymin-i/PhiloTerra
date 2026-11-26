import { Component, type ReactNode } from 'react'

interface Props {
  /** What to show instead of the failed subtree; `reset` renders it again. */
  fallback: (reset: () => void) => ReactNode
  /** When this changes (e.g. a new place), a failed subtree gets another try. */
  resetKey?: unknown
  children: ReactNode
}

interface State {
  failed: boolean
  resetKey: unknown
}

/**
 * Contains a render or effect error to one part of the app (a panel section,
 * a map layer), so third-party data in an unexpected shape can't blank the
 * whole page. React logs the error to the console itself.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, resetKey: undefined }

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return Object.is(props.resetKey, state.resetKey)
      ? null
      : { failed: false, resetKey: props.resetKey }
  }

  reset = () => this.setState({ failed: false })

  render() {
    return this.state.failed ? this.props.fallback(this.reset) : this.props.children
  }
}
