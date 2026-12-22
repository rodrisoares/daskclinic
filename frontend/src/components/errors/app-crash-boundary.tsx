import { Component } from 'react';
import type { ReactNode } from 'react';
import { PageCrash } from './page-crash';

interface State {
  crash: { error: unknown } | null;
}

/** O último recurso: pega o que quebra por fora do roteador. */
export class AppCrashBoundary extends Component<
  { children: ReactNode },
  State
> {
  override state: State = { crash: null };

  static getDerivedStateFromError(error: unknown): State {
    return { crash: { error } };
  }

  override render() {
    const { crash } = this.state;
    return crash ? <PageCrash error={crash.error} /> : this.props.children;
  }
}
