import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs, router } from 'expo-router';
import { BottomTabBar } from 'expo-router/js-tabs';
import { MotionPressable as Pressable } from '../../components/ui/Motion';
import { View, Text, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { typography } from '../../theme/typography';
import { useAppTheme } from '../../theme/ThemeProvider';
import { useProviderState } from '../../features/provider/ProviderContext';

export const unstable_settings = { initialRouteName: 'index' };

export default function TabLayout() {
  const { colors } = useAppTheme();
  const { userId, role, initializing } = useProviderState();
  const showAddService = Boolean(
    userId && (role === 'provider' || role === 'admin') && !initializing,
  );
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const bottomPadding = Math.max(
    insets.bottom,
    Platform.OS === 'web' ? 24 : 12,
  );
  const tabBarHeight =
    68 +
    bottomPadding +
    Math.max(0, fontScale - 1) * typography.caption.lineHeight;
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <BottomTabBar {...props} />}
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
            height: tabBarHeight,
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
            tabBarItemStyle:
              showAddService && Platform.OS !== 'web'
                ? { marginEnd: 36 }
                : undefined,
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
            tabBarItemStyle:
              showAddService && Platform.OS !== 'web'
                ? { marginStart: 36 }
                : undefined,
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
      {showAddService ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            bottom:
              Platform.OS === 'web' ? tabBarHeight - 6 : bottomPadding + 12,
            left: '50%',
            marginLeft: -36,
            width: 72,
            alignItems: 'center',
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="إضافة خدمة"
            accessibilityHint="افتح نموذج إضافة خدمة جديدة"
            onPress={() => router.push('/provider/add')}
            style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              borderWidth: 4,
              borderColor: colors.tabBar,
              backgroundColor: colors.actionBackground,
              alignItems: 'center',
              justifyContent: 'center',
              elevation: 6,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.18,
              shadowRadius: 5,
            }}
          >
            <MaterialCommunityIcons
              name="plus"
              size={30}
              color={colors.onPrimary}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
