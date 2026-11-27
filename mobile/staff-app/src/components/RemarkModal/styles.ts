import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: Color.scrim,
  },
  sheet: {
    backgroundColor: Color.white,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  title: {
    fontSize: FontSize.section,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  input: {
    minHeight: Size.inputHeight * 2,
    borderWidth: Size.border,
    borderColor: Color.borderStrong,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    fontSize: FontSize.md,
    color: Color.textPrimary,
    textAlignVertical: 'top',
  },
  inputError: {
    borderColor: Color.danger,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  error: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Color.dangerText,
  },
  counter: {
    fontSize: FontSize.xs,
    color: Color.textMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  action: {
    flex: 1,
  },
});
