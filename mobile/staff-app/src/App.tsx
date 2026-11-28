import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';

import { store } from '@/redux/store';
import { demoAutoSignIn } from '@/dev/demoAutoSignIn';
import RootNavigator from '@/navigation/RootNavigator';
import ToastHost from '@/components/ToastHost';
import { Color } from '@/utils/Theme';

demoAutoSignIn();

const App = () => (
  <Provider store={store}>
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={Color.canvas} />
      <RootNavigator />
      <ToastHost />
    </SafeAreaProvider>
  </Provider>
);

export default App;
