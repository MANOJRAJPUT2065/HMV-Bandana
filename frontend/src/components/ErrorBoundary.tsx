import { Component, type ErrorInfo, type ReactNode } from "react";
import { en } from "@/i18n/en";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Never log sensitive state or tokens.
  }

  render() {
    if (this.state.hasError) {
      return (
        <Card className="mx-auto my-8 max-w-md p-6 text-center">
          <h2 className="text-lg font-bold text-warm-text">{en.app.errorTitle}</h2>
          <p className="mt-2 text-sm text-warm-muted">
            This screen ran into an unexpected problem. Try reloading it.
          </p>
          <Button
            className="mt-4"
            onClick={() => this.setState({ hasError: false })}
          >
            {en.app.retry}
          </Button>
        </Card>
      );
    }
    return this.props.children;
  }
}
