import { StyleSheet } from 'react-native';

import { Color, FontSize, FontWeight, Radius, Size, Spacing } from '@/utils/Theme';

export const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  headerText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  greeting: {
    fontSize: FontSize.lg + 2,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  school: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
  },
  bell: {
    padding: Spacing.xxs,
  },
  bellDot: {
    position: 'absolute',
    top: Spacing.xxs,
    right: Spacing.xxs,
    width: Size.dot + 2,
    height: Size.dot + 2,
    borderRadius: Radius.pill,
    backgroundColor: Color.notification,
    borderWidth: 2,
    borderColor: Color.canvas,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  personText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  personStatus: {
    alignSelf: 'center',
  },
  personName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  personDetail: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
  },
  eventDivider: {
    borderTopWidth: Size.border,
    borderTopColor: Color.border,
  },
  pressed: {
    backgroundColor: Color.sunken,
  },
  dateBlock: {
    width: Size.dateBlock,
    height: Size.dateBlock,
    borderRadius: Radius.md,
    backgroundColor: Color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateMonth: {
    fontSize: FontSize.xxs,
    fontWeight: FontWeight.bold,
    color: Color.primary,
  },
  dateDay: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Color.textPrimary,
  },
  eventText: {
    flex: 1,
    gap: Spacing.xxxs,
  },
  eventTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Color.textPrimary,
  },
  eventWhen: {
    fontSize: FontSize.sm,
    color: Color.textSecondary,
  },
  empty: {
    fontSize: FontSize.base,
    color: Color.textSecondary,
    padding: Spacing.md,
  },
});
