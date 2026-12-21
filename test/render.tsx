import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TestDbProvider } from '@/db/react';
import { I18nProvider } from '@/i18n';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { MIN_TAP_TARGET } from '@/theme/tokens';
import { ToastHost } from '@/ui/Toast';
import { createTestRepos } from './db';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

/** Renders a screen with every app provider and a real (in-memory SQLite) database. */
export async function renderScreen(
  ui: ReactElement,
  opts: { language?: string; test?: ReturnType<typeof createTestRepos> } = {},
) {
  const test = opts.test ?? createTestRepos();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider preference="dark">
        <I18nProvider preferred={opts.language ?? 'en'} deviceTags={['en-US']}>
          <TestDbProvider
            value={{ name: 'app', repos: test.repos, bus: test.deps.bus, clock: test.clock }}
          >
            {ui}
            <ToastHost />
          </TestDbProvider>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return test;
}

const INTERACTIVE = ['button', 'radio', 'checkbox', 'switch', 'adjustable'] as const;

/**
 * Accessibility bar from the brief: every control on screen has a spoken name and is at least
 * 44 pt tall (via minHeight/height, or hitSlop that makes up the difference). Fails with a list
 * of every offending control.
 */
export function expectAccessibleControls() {
  const controls = INTERACTIVE.flatMap((role) => screen.queryAllByRole(role));
  expect(controls.length).toBeGreaterThan(0);
  const problems: string[] = [];
  for (const el of controls) {
    const props = el.props as {
      accessibilityLabel?: string;
      style?: unknown;
      hitSlop?: number | { top?: number; bottom?: number };
      testID?: string;
    };
    const name = props.accessibilityLabel ?? textOf(el);
    const style = StyleSheet.flatten(props.style as never) as
      { minHeight?: number; height?: number } | undefined;
    const slop =
      typeof props.hitSlop === 'number'
        ? props.hitSlop * 2
        : (props.hitSlop?.top ?? 0) + (props.hitSlop?.bottom ?? 0);
    const height = Math.max(style?.minHeight ?? 0, style?.height ?? 0) + slop;
    const id = props.testID ?? name;
    if (!/\S/.test(name)) problems.push(`${id}: no accessible name`);
    if (height < MIN_TAP_TARGET) problems.push(`${id}: tap target ${height} < ${MIN_TAP_TARGET}`);
  }
  expect(problems).toEqual([]);
}

function textOf(el: { children: unknown[] }): string {
  return el.children
    .map((c) =>
      typeof c === 'string'
        ? c
        : c && typeof c === 'object' && 'children' in c
          ? textOf(c as { children: unknown[] })
          : '',
    )
    .join('');
}
