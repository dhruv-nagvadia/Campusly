import type { RouteProp } from '@react-navigation/native';

import type { MainTabParamList, TabName } from '@/navigation/types';

/** Stands in for any tab whose screen is not designed yet. */
export type PlaceholderRoute = RouteProp<MainTabParamList, TabName>;
