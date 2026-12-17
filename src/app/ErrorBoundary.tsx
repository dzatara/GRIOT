import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '../ui/theme/useTheme';
import { useT } from '../ui/i18n/useT';

/**
 * The net under the whole app.
 *
 * A journal that shows a red screen when one card throws has lost the user's trust in the place they keep
 * their private writing. This catches the fault, records it, and offers one honest action: try again. The
 * fallback is announced to assistive tech, because an error that is only a colour is not an error message.
 */

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Called once per caught error. The app passes the crash log's recorder. */
  onError?: (error: unknown, info: { source: string }) => void;
  /** Shown instead of the tree. Defaults to the built-in fallback. */
  fallback?: (reset: () => void) => ReactNode;
  /**
   * Hands the crash log to the user so they can send it to us. On-device only means nothing is uploaded,
   * so this is the whole delivery mechanism for a beta.
   */
  onShareReport?: () => void;
}

interface ErrorBoundaryState {
  failed: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    // One place, one call: the recorder decides what to keep. The component info is a component stack, not
    // a JS stack, so it is passed as the source rather than pretending to be a stack trace.
    this.props.onError?.(error, { source: `render${info.componentStack ? `:${firstLine(info.componentStack)}` : ''}` });
  }

  reset = (): void => {
    this.setState({ failed: false });
  };

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.reset);
    return <Fallback onReset={this.reset} onShareReport={this.props.onShareReport} />;
  }
}

function firstLine(stack: string): string {
  return (stack.split('\n').find((line) => line.trim().length > 0) ?? '').trim().slice(0, 80);
}

function Fallback({ onReset, onShareReport }: { onReset: () => void; onShareReport?: () => void }) {
  const theme = useTheme();
  const t = useT();
  const styles = makeStyles(theme);

  return (
    <View style={styles.wrap} accessibilityRole="alert" accessible>
      <Text style={styles.title}>{t('common.errorTitle')}</Text>
      <Text style={styles.body}>{t('common.errorBody')}</Text>
      <Pressable
        onPress={onReset}
        accessibilityRole="button"
        accessibilityLabel={t('common.retry')}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{t('common.retry')}</Text>
      </Pressable>

      {onShareReport ? (
        // The only way a fault reaches us when nothing is uploaded. Placed second: retrying is what the
        // user wants first; reporting is what we need.
        <Pressable
          onPress={onShareReport}
          accessibilityRole="button"
          accessibilityLabel={t('common.sendReport')}
          accessibilityHint={t('common.sendReportHint')}
          style={styles.secondary}
        >
          <Text style={styles.secondaryText}>{t('common.sendReport')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function makeStyles(theme: Theme) {
  const { color, space, radius, type, size } = theme;
  return StyleSheet.create({
    wrap: {
      flex: 1,
      backgroundColor: color.bg,
      padding: space[5],
      justifyContent: 'center',
      gap: space[3],
    },
    title: {
      fontSize: type.title.size,
      lineHeight: type.title.lineHeight,
      fontWeight: type.title.weight,
      color: color.text,
    },
    body: {
      fontSize: type.body.size,
      lineHeight: type.body.lineHeight,
      color: color.textSecondary,
    },
    secondary: {
      minHeight: size.touchTarget,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: radius.md,
      borderWidth: size.hairline,
      borderColor: color.hairline,
      paddingHorizontal: space[4],
    },
    secondaryText: {
      fontSize: type.body.size,
      fontWeight: '600',
      color: color.text,
    },
    button: {
      minHeight: size.touchTarget,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: radius.md,
      backgroundColor: color.accent,
      paddingHorizontal: space[4],
    },
    buttonText: {
      fontSize: type.body.size,
      fontWeight: '600',
      color: color.onAccent,
    },
  });
}
