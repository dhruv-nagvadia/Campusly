import { Alert } from 'react-native';

/** For actions whose screen is not designed or built yet. */
export const showComingSoon = (feature: string): void => {
  Alert.alert(feature, 'This part of the demo is not built yet.');
};
