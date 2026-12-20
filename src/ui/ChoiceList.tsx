import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon } from './Icon';

export interface Choice<T extends string | number> {
  value: T;
  label: string;
  description?: string;
}

interface BaseProps<T extends string | number> {
  label?: string;
  help?: string;
  options: readonly Choice<T>[];
  testID?: string;
}

function Row({
  selected,
  multi,
  label,
  description,
  onPress,
  testID,
}: {
  selected: boolean;
  multi: boolean;
  label: string;
  description?: string;
  onPress: () => void;
  testID?: string;
}) {
  const { colors, radii, spacing } = useTheme();
  const icon = multi
    ? selected
      ? 'checkbox'
      : 'square-outline'
    : selected
      ? 'radio-button-on'
      : 'radio-button-off';
  return (
    <Pressable
      testID={testID}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: CONTROL_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radii.md,
        // Selection is shown by icon shape AND border weight, never by colour alone.
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
      })}
    >
      <Icon name={icon} color={selected ? 'primaryText' : 'textMuted'} />
      <View style={{ flex: 1 }}>
        <AppText variant={selected ? 'bodyStrong' : 'body'}>{label}</AppText>
        {description ? (
          <AppText variant="caption" color="textMuted">
            {description}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

function Frame({
  label,
  help,
  children,
  multi,
}: {
  label?: string;
  help?: string;
  children: React.ReactNode;
  multi: boolean;
}) {
  const { spacing } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm }}
      accessibilityRole={multi ? undefined : 'radiogroup'}
      accessibilityLabel={label}
    >
      {label ? <AppText variant="label">{label}</AppText> : null}
      {children}
      {help ? (
        <AppText variant="caption" color="textMuted">
          {help}
        </AppText>
      ) : null}
    </View>
  );
}

/** Single choice (radio list). */
export function ChoiceList<T extends string | number>({
  value,
  onChange,
  ...props
}: BaseProps<T> & { value: T | null; onChange: (v: T) => void }) {
  return (
    <Frame label={props.label} help={props.help} multi={false}>
      {props.options.map((o) => (
        <Row
          key={String(o.value)}
          testID={props.testID ? `${props.testID}-${o.value}` : undefined}
          multi={false}
          selected={o.value === value}
          label={o.label}
          description={o.description}
          onPress={() => onChange(o.value)}
        />
      ))}
    </Frame>
  );
}

/** Multiple choice (checkbox list). */
export function MultiChoiceList<T extends string | number>({
  values,
  onChange,
  ...props
}: BaseProps<T> & { values: readonly T[]; onChange: (v: T[]) => void }) {
  return (
    <Frame label={props.label} help={props.help} multi>
      {props.options.map((o) => {
        const selected = values.includes(o.value);
        return (
          <Row
            key={String(o.value)}
            testID={props.testID ? `${props.testID}-${o.value}` : undefined}
            multi
            selected={selected}
            label={o.label}
            description={o.description}
            onPress={() =>
              onChange(selected ? values.filter((v) => v !== o.value) : [...values, o.value])
            }
          />
        );
      })}
    </Frame>
  );
}
