import { Text, View, type ViewStyle } from 'react-native';

import { makeStyles, radius, spacing } from '@/theme';
import { formatDateForDisplay, parseIsoDate, toIsoDate } from '@/utils/date';

interface DateFieldProps {
  label?: string;
  value: Date | null;
  onChange: (date: Date) => void;
  error?: string;
  helper?: string;
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  defaultDate?: Date;
  containerStyle?: ViewStyle;
  testID?: string;
}

/**
 * Web twin of DateField. The native picker library has no browser version, so
 * a real <input type="date"> sits invisibly over the field: tapping it opens
 * the browser's own picker (the date wheel on iPhone Safari). The field looks
 * and formats exactly like the native one.
 */
export function DateField({
  label,
  value,
  onChange,
  error,
  helper,
  placeholder = 'DD/MM/YYYY',
  minimumDate,
  maximumDate,
  containerStyle,
  testID,
}: DateFieldProps) {
  const styles = useStyles();

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <View style={[styles.field, !!error && styles.fieldError]}>
        <Text style={[styles.text, !value && styles.placeholder]}>
          {value ? formatDateForDisplay(value) : placeholder}
        </Text>
        <input
          type="date"
          aria-label={label}
          data-testid={testID}
          value={value ? toIsoDate(value) : ''}
          min={minimumDate ? toIsoDate(minimumDate) : undefined}
          max={maximumDate ? toIsoDate(maximumDate) : undefined}
          onChange={(event) => {
            const picked = parseIsoDate(event.currentTarget.value);
            if (picked) onChange(picked);
          }}
          onClick={(event) => {
            // Desktop browsers only open the calendar from its small icon;
            // open it from anywhere on the field instead.
            try {
              (event.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
            } catch {
              // Not allowed in this browser: the default behaviour still works.
            }
          }}
          style={overlay}
        />
      </View>

      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
    </View>
  );
}

/** Covers the whole field, invisible. 16px stops iPhone Safari zooming in on tap. */
const overlay = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  opacity: 0,
  border: 0,
  margin: 0,
  padding: 0,
  fontSize: 16,
  cursor: 'pointer',
  WebkitAppearance: 'none',
} as const;

const useStyles = makeStyles(({ colors, type }) => ({
  container: { marginBottom: spacing.base },
  label: { ...type.label, marginBottom: spacing.xs },
  field: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.base,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
  },
  fieldError: { borderColor: colors.danger },
  text: { ...type.body, flex: 1 },
  placeholder: { color: colors.textDisabled },
  error: { ...type.caption, color: colors.danger, marginTop: spacing.xs },
  helper: { ...type.caption, marginTop: spacing.xs },
}));
