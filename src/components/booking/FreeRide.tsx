import { Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { makeStyles, radius, spacing } from '@/theme';

/**
 * The full fare, crossed out, shown before the discounted fare on a customer's
 * free rides (the first few orders carry no platform commission). Renders
 * nothing when the price was not discounted.
 */
export function WasPrice({
  originalFare,
  style,
}: {
  originalFare: number | null | undefined;
  style?: StyleProp<TextStyle>;
}) {
  const styles = useStyles();
  if (originalFare == null) return null;

  return (
    <Text style={[styles.was, style]} accessibilityLabel={`was ₦${originalFare.toLocaleString()}`}>
      ₦{originalFare.toLocaleString()}
    </Text>
  );
}

/** "Free ride" note for a discounted quote: what they save and how many such rides remain. */
export function FreeRideNote({
  fare,
  originalFare,
  freeRidesLeft,
  style,
}: {
  fare: number;
  originalFare: number | null | undefined;
  freeRidesLeft?: number | null;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  if (originalFare == null) return null;

  // freeRidesLeft counts this ride too; null means the promo has no limit.
  const after = freeRidesLeft == null ? null : Math.max(0, freeRidesLeft - 1);

  return (
    <View style={[styles.note, style]} accessibilityRole="text">
      <Text style={styles.noteTitle}>
        🎉 No platform fee — you save ₦{(originalFare - fare).toLocaleString()}
      </Text>
      <Text style={styles.noteBody}>
        {after == null
          ? 'Promo on now: no platform fee on your rides while it lasts.'
          : after > 0
            ? `One of your free rides. ${after} more after this one.`
            : 'This is your last free ride.'}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  was: {
    ...type.caption,
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  note: {
    gap: 2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySubtle,
  },
  noteTitle: { ...type.bodySmall, fontWeight: '700', color: colors.primaryDarker },
  noteBody: { ...type.caption, color: colors.primaryDarker },
}));
