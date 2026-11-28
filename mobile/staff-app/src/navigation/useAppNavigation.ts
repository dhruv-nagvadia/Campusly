import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList, TabName } from '@/navigation/types';

export type AppNavigation = NativeStackNavigationProp<RootStackParamList>;

/** Navigation for any screen: push detail screens, or jump to a tab with openTab. */
export const useAppNavigation = () => {
  const navigation = useNavigation<AppNavigation>();
  const openTab = (tab: TabName) => navigation.navigate('Main', { screen: tab });
  return { navigation, openTab };
};
