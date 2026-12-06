import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { View, Text, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { typography } from '../../theme/typography';
import { useAppTheme } from '../../theme/ThemeProvider';
import { useProviderState } from '../../features/provider/ProviderContext';

export const unstable_settings = { initialRouteName: 'index' };

export default function TabLayout() {
  const { colors } = useAppTheme();
  const { userId } = useProviderState();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const bottomPadding = Math.max(insets.bottom, 12);
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        tabBarLabelStyle: typography.caption,
        tabBarLabel: ({ focused, color, children }) => (
          <Text
            style={[
              typography.caption,
              {
                color,
                fontFamily: focused
                  ? typography.button.fontFamily
                  : typography.caption.fontFamily,
              },
            ]}
          >
            {children}
          </Text>
        ),
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          height:
            68 +
            bottomPadding +
            Math.max(0, fontScale - 1) * typography.caption.lineHeight,
          paddingTop: 8,
          paddingBottom: bottomPadding,
          backgroundColor: colors.tabBar,
          borderTopColor: colors.divider,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'الرئيسية',
          tabBarIcon: ({ focused, color, size }) => (
            <View
              style={{
                width: 56,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: focused
                  ? colors.actionBackground
                  : 'transparent',
              }}
            >
              <MaterialCommunityIcons
                name={focused ? 'home' : 'home-outline'}
                color={
                  focused
                    ? colors.onPrimary
                    : typeof color === 'string'
                      ? color
                      : colors.muted
                }
                size={size}
              />
            </View>
          ),
          tabBarAccessibilityLabel: 'الرئيسية',
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'الخدمات',
          tabBarIcon: ({ focused, color, size }) => (
            <View
              style={{
                width: 56,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: focused
                  ? colors.actionBackground
                  : 'transparent',
              }}
            >
              <MaterialCommunityIcons
                name={focused ? 'compass' : 'compass-outline'}
                color={
                  focused
                    ? colors.onPrimary
                    : typeof color === 'string'
                      ? color
                      : colors.muted
                }
                size={size}
              />
            </View>
          ),
          tabBarAccessibilityLabel: 'الخدمات',
        }}
      />
      <Tabs.Screen
        name="my-services"
        options={{
          title: 'خدماتي',
          href: userId ? undefined : null,
          tabBarIcon: ({ focused, color, size }) => (
            <View
              style={{
                width: 56,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: focused
                  ? colors.actionBackground
                  : 'transparent',
              }}
            >
              <MaterialCommunityIcons
                name={focused ? 'briefcase' : 'briefcase-outline'}
                color={
                  focused
                    ? colors.onPrimary
                    : typeof color === 'string'
                      ? color
                      : colors.muted
                }
                size={size}
              />
            </View>
          ),
          tabBarAccessibilityLabel: 'خدماتي',
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'المزيد',
          tabBarIcon: ({ focused, color, size }) => (
            <View
              style={{
                width: 56,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: focused
                  ? colors.actionBackground
                  : 'transparent',
              }}
            >
              <MaterialCommunityIcons
                name="dots-horizontal"
                color={
                  focused
                    ? colors.onPrimary
                    : typeof color === 'string'
                      ? color
                      : colors.muted
                }
                size={size}
              />
            </View>
          ),
          tabBarAccessibilityLabel: 'المزيد',
        }}
      />
    </Tabs>
  );
}
