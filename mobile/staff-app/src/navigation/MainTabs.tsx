import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { HEADERLESS_TABS } from '@/navigation/tabConfig';
import { screenForTab } from '@/navigation/tabScreens';
import type { MainTabParamList } from '@/navigation/types';
import { useMainTabs } from '@/navigation/useMainTabs';
import { Color, FontSize, FontWeight } from '@/utils/Theme';

const Tab = createBottomTabNavigator<MainTabParamList>();

const MainTabs = () => {
  const { tabs, badgeFor, titleFor } = useMainTabs();

  return (
    <Tab.Navigator
      screenOptions={{
        headerTitleAlign: 'center',
        headerShadowVisible: false,
        headerStyle: { backgroundColor: Color.canvas },
        headerTitleStyle: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Color.textPrimary },
        tabBarActiveTintColor: Color.primary,
        tabBarInactiveTintColor: Color.textMuted,
        tabBarStyle: { backgroundColor: Color.white, borderTopColor: Color.border },
        tabBarLabelStyle: { fontSize: FontSize.xxs, fontWeight: FontWeight.medium },
        tabBarBadgeStyle: { backgroundColor: Color.notification, fontSize: FontSize.xxs },
        sceneStyle: { backgroundColor: Color.canvas },
      }}
    >
      {tabs.map((tab) => (
        <Tab.Screen
          key={tab.name}
          name={tab.name}
          component={screenForTab(tab.name)}
          options={{
            title: titleFor(tab.name, tab.label),
            tabBarLabel: tab.label,
            headerShown: !HEADERLESS_TABS.includes(tab.name),
            tabBarBadge: badgeFor(tab.name),
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons name={focused ? tab.activeIcon : tab.icon} color={color} size={size} />
            ),
          }}
        />
      ))}
    </Tab.Navigator>
  );
};

export default MainTabs;
