import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

import { Color, FontSize, FontWeight } from '@/utils/Theme';

/** Header for every screen pushed on top of the tabs (details, forms). */
export const detailScreenOptions: NativeStackNavigationOptions = {
  headerShown: true,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
  headerTintColor: Color.textPrimary,
  headerStyle: { backgroundColor: Color.canvas },
  headerTitleStyle: { fontSize: FontSize.md + 1, fontWeight: FontWeight.semibold, color: Color.textPrimary },
  contentStyle: { backgroundColor: Color.canvas },
};
