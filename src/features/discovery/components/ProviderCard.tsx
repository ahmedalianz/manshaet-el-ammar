import { RatingSummary } from '../../reviews/ReviewUi';
import Svg, { Path } from 'react-native-svg';
import { ApprovedPhoto } from '../../photos/ApprovedPhoto';
import { FavoriteButton } from '../../local/FavoriteButton';
import { MotionPressable as Pressable } from '../../../components/ui/Motion';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { type ReactNode } from 'react';
import { categoryImages } from '../data/categoryImages';

import type { ThemeColors } from '../../../theme/colors';
import { useAppTheme, useThemedStyles } from '../../../theme/ThemeProvider';
import { spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';
import type { ServiceProvider, ServiceCategory } from '../types';
import { useProviderContactActions } from '../useProviderContactActions';
import { providerContactNumber } from '../contact';
import { fetchProvider } from '../../provider/firebaseRepository';
import { db } from '../../../lib/firebase/firestore';
import { CategoryIcon } from './DiscoveryUi';

export function ProviderCard({
  provider,
  onPress,
  category,
  presentation = 'default',
  managementActions,
}: {
  provider: ServiceProvider;
  category?: ServiceCategory;
  onPress: () => void;
  presentation?: 'default' | 'home' | 'directory' | 'illustrated' | 'compact';
  managementActions?: ReactNode;
}) {
  const home = presentation === 'home';
  const photo =
    presentation === 'illustrated'
      ? provider.placePhoto?.thumbnailUrl || categoryImages[provider.categoryId]
      : undefined;
  const { colors, resolved } = useAppTheme();
  const dark = resolved === 'dark';
  const tint =
    category?.group === 'health'
      ? colors.categoryLavender
      : category?.group === 'trades' && provider.categoryId !== 'appliances'
        ? colors.categorySand
        : colors.categoryBlue;
  const callColor = dark ? '#9DCAFF' : '#0865AE';
  const whatsappColor = dark ? '#84D5AD' : '#087D3D';
  const styles = useThemedStyles(createStyles);
  const phoneAvailable = Boolean(providerContactNumber(provider));
  const whatsappAvailable = Boolean(
    providerContactNumber(provider, 'whatsapp'),
  );
  const { busy, performContact } = useProviderContactActions(async () => {
    if (!db) throw new Error('Database unavailable');
    return fetchProvider(db, provider.id);
  }, provider);

  const directory = presentation === 'directory';
  const location = provider.address?.trim();
  const displayLocation =
    provider.serviceMode === 'mobile' ? 'خدمة متنقلة' : location;
  if (presentation === 'compact') {
    return (
      <View style={styles.compactCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`تفاصيل ${provider.name}`}
          onPress={onPress}
          style={styles.compactPhotoButton}
        >
          <ApprovedPhoto
            lazy
            uri={provider.placePhoto?.thumbnailUrl}
            fallback={categoryImages[provider.categoryId]}
            fallbackElement={
              <CategoryIcon icon={category?.icon ?? 'briefcase-outline'} />
            }
            style={styles.compactPhoto}
            accessibilityLabel={
              provider.placePhoto
                ? `صورة مكان خدمة ${provider.name}`
                : `صورة توضيحية لقسم ${category?.name ?? 'الخدمة'}`
            }
          />
        </Pressable>
        <View style={styles.compactBody}>
          <View style={styles.headerRow}>
            <Pressable
              accessible={false}
              onPress={onPress}
              style={styles.header}
            >
              <Text numberOfLines={2} style={styles.compactName}>
                {provider.name}
              </Text>
              <Text numberOfLines={1} style={styles.serviceTitle}>
                {provider.serviceTitle}
              </Text>
              <RatingSummary provider={provider} />
              {displayLocation ? (
                <View style={styles.addressRow}>
                  <MaterialCommunityIcons
                    name="map-marker-outline"
                    size={16}
                    color={colors.muted}
                    accessibilityElementsHidden
                  />
                  <Text numberOfLines={1} style={styles.address}>
                    {displayLocation}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            <FavoriteButton provider={provider} iconOnly />
          </View>
          {provider.cachedAt ? (
            <Text style={styles.address}>بيانات محفوظة</Text>
          ) : null}
          {provider.dataSource !== 'firestore' ? (
            <Text style={styles.address}>بيانات تجريبية</Text>
          ) : null}
          <View style={styles.compactActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`عرض تفاصيل ${provider.name}`}
              onPress={onPress}
              style={styles.detailsButton}
            >
              <Text style={styles.categoryLabel}>التفاصيل</Text>
              <MaterialCommunityIcons
                name="chevron-left"
                size={20}
                color={colors.primaryDark}
                accessibilityElementsHidden
              />
            </Pressable>
            <View style={styles.compactContacts}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  phoneAvailable
                    ? `اتصال بـ ${provider.name}`
                    : 'رقم التواصل غير متاح'
                }
                accessibilityState={{ disabled: !phoneAvailable || busy, busy }}
                disabled={!phoneAvailable || busy}
                onPress={() => void performContact('call')}
                style={[
                  styles.compactContact,
                  {
                    backgroundColor: dark ? '#233F59' : '#E4F1FF',
                    opacity: phoneAvailable ? 1 : 0.4,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="phone-outline"
                  size={23}
                  color={callColor}
                  accessibilityElementsHidden
                />
              </Pressable>
              {whatsappAvailable ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`واتساب ${provider.name}`}
                  disabled={busy}
                  accessibilityState={{ disabled: busy, busy }}
                  onPress={() => void performContact('whatsapp')}
                  style={[
                    styles.compactContact,
                    { backgroundColor: dark ? '#204337' : '#E2F6EC' },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="whatsapp"
                    size={24}
                    color={whatsappColor}
                    accessibilityElementsHidden
                  />
                </Pressable>
              ) : null}
            </View>
          </View>
          {managementActions}
        </View>
      </View>
    );
  }
  const content = (
    <>
      <View style={styles.headerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`تفاصيل ${provider.name}`}
          accessibilityHint={`${provider.serviceTitle}${displayLocation ? `، ${displayLocation}` : ''}. اضغط لعرض التفاصيل كاملة`}
          onPress={(event) => {
            event?.stopPropagation();
            onPress();
          }}
          style={({ pressed }) => [styles.header, pressed && styles.pressed]}
        >
          <View style={[styles.topRow, home && styles.homeTopRow]}>
            {!photo ? (
              provider.placePhoto?.thumbnailUrl ||
              provider.categoryId === 'other' ? (
                <ApprovedPhoto
                  lazy
                  uri={provider.placePhoto?.thumbnailUrl}
                  fallback={categoryImages[provider.categoryId]}
                  fallbackElement={
                    <CategoryIcon
                      icon={category?.icon ?? 'briefcase-outline'}
                    />
                  }
                  style={
                    home
                      ? styles.homeIcon
                      : { width: 48, height: 48, borderRadius: 14 }
                  }
                  accessibilityLabel={
                    provider.placePhoto
                      ? `صورة مكان خدمة ${provider.name}`
                      : 'شعار منشأة العمار'
                  }
                />
              ) : home ? (
                <View style={[styles.homeIcon, { backgroundColor: tint }]}>
                  <MaterialCommunityIcons
                    name={category?.icon ?? 'briefcase-outline'}
                    size={32}
                    color={colors.primaryDark}
                    accessibilityElementsHidden
                  />
                </View>
              ) : (
                <CategoryIcon icon={category?.icon ?? 'briefcase-outline'} />
              )
            ) : null}
            <View style={[styles.details, home && styles.homeDetails]}>
              <Text style={[styles.name, home && styles.homeName]}>
                {provider.name}
              </Text>
              <Text
                numberOfLines={2}
                style={[styles.serviceTitle, home && styles.homeServiceTitle]}
              >
                {provider.serviceTitle}
              </Text>
              <RatingSummary provider={provider} />
              {displayLocation ? (
                <View style={styles.addressRow}>
                  <MaterialCommunityIcons
                    name="map-marker-outline"
                    size={home ? 17 : 14}
                    color={colors.muted}
                    accessibilityElementsHidden
                  />
                  <Text numberOfLines={1} style={styles.address}>
                    {displayLocation}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
          {provider.dataSource !== 'firestore' ? (
            <View style={styles.demoBadge}>
              <Text style={styles.demoBadgeText}>بيانات تجريبية</Text>
            </View>
          ) : null}
        </Pressable>
        <View style={home ? styles.homeFavorite : undefined}>
          <FavoriteButton provider={provider} iconOnly />
        </View>
      </View>
      {provider.cachedAt ? (
        <Text style={styles.address}>
          بيانات محفوظة —{' '}
          {new Date(provider.cachedAt).toLocaleDateString('ar-EG')}
        </Text>
      ) : null}
      <View style={[styles.actions, home && styles.homeActions]}>
        {home && category ? (
          <View style={[styles.categoryBadge, { backgroundColor: tint }]}>
            <MaterialCommunityIcons
              name={category.icon}
              size={20}
              color={colors.primaryDark}
              accessibilityElementsHidden
            />
            <Text style={styles.categoryLabel}>{category.name}</Text>
          </View>
        ) : null}
        {home ? <View style={styles.actionDivider} /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            phoneAvailable
              ? `اتصال بـ ${provider.name}`
              : 'رقم الموبايل مش متاح دلوقتي'
          }
          disabled={!phoneAvailable || busy}
          accessibilityState={{ disabled: !phoneAvailable || busy, busy }}
          onPress={(event) => {
            event?.stopPropagation();
            void performContact('call');
          }}
          style={[
            styles.actionDisabled,
            phoneAvailable && styles.callEnabled,
            home && styles.homeContact,
            home && {
              backgroundColor: phoneAvailable
                ? dark
                  ? '#233F59'
                  : '#E4F1FF'
                : colors.surfaceLow,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="phone-outline"
            size={home ? 25 : 17}
            color={
              phoneAvailable
                ? home
                  ? callColor
                  : colors.onPrimary
                : colors.muted
            }
          />
          {!home ? (
            <Text
              style={[
                styles.actionDisabledText,
                phoneAvailable && { color: colors.onPrimary },
              ]}
            >
              {phoneAvailable ? 'اتصال' : 'اتصال غير متاح'}
            </Text>
          ) : null}
        </Pressable>
        {whatsappAvailable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`واتساب ${provider.name}`}
            disabled={busy}
            accessibilityState={{ disabled: busy, busy }}
            onPress={(event) => {
              event?.stopPropagation();
              void performContact('whatsapp');
            }}
            style={[
              styles.actionDisabled,
              styles.whatsappEnabled,
              home && styles.homeContact,
              home && { backgroundColor: dark ? '#204337' : '#E2F6EC' },
            ]}
          >
            <MaterialCommunityIcons
              name="whatsapp"
              size={home ? 25 : 17}
              color={home ? whatsappColor : colors.primaryDark}
            />
            {!home ? (
              <Text
                style={[
                  styles.actionDisabledText,
                  { color: colors.primaryDark },
                ]}
              >
                واتساب
              </Text>
            ) : null}
          </Pressable>
        ) : null}
      </View>
      {managementActions ? (
        <View style={styles.managementActions}>{managementActions}</View>
      ) : null}
    </>
  );
  if (photo) {
    return (
      <View style={[styles.card, styles.illustratedCard]}>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.photoBackdrop}
        >
          <ApprovedPhoto
            lazy
            uri={provider.placePhoto?.thumbnailUrl}
            fallback={categoryImages[provider.categoryId]}
            accessible={false}
            style={styles.photo}
          />
        </View>
        <View style={styles.illustratedContent}>{content}</View>
      </View>
    );
  }
  return home ? (
    <Pressable
      testID="home-provider-card"
      accessible={false}
      onPress={onPress}
      style={[styles.card, styles.homeCard, { borderColor: tint }]}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.homeWave}
      >
        <Svg
          width="100%"
          height="90"
          viewBox="0 0 400 90"
          preserveAspectRatio="none"
        >
          <Path
            d="M0 90 C130 100 170 55 270 68 S360 72 400 10 L400 90Z"
            fill={tint}
            opacity={0.55}
          />
          <Path
            d="M310 90 C355 78 355 30 400 0 L400 90Z"
            fill={tint}
            opacity={0.7}
          />
        </Svg>
      </View>
      {content}
    </Pressable>
  ) : (
    <View style={[styles.card, directory && styles.directoryCard]}>
      {content}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    compactCard: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 12,
      padding: 8,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    compactPhotoButton: {
      width: '28%',
      maxWidth: 112,
      minHeight: 112,
      borderRadius: 15,
      overflow: 'hidden',
      backgroundColor: colors.surfaceContainer,
    },
    compactPhoto: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      borderRadius: 15,
    },
    compactBody: {
      flex: 1,
      minWidth: 0,
      justifyContent: 'space-between',
      gap: 6,
    },
    compactName: {
      ...typography.title,
      color: colors.textPrimary,
      writingDirection: 'rtl',
      textAlign: 'auto',
      fontSize: 18,
      lineHeight: 27,
    },
    compactActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    compactContacts: { flexDirection: 'row', gap: 6 },
    compactContact: {
      minWidth: 44,
      minHeight: 44,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
    detailsButton: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 8,
      borderRadius: 22,
      backgroundColor: colors.surfaceContainer,
    },
    card: {
      padding: 14,
      gap: spacing.sm,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.surfaceContainer,
    },
    directoryCard: {
      padding: 14,
      borderRadius: 18,
      gap: 8,
      borderColor: colors.divider,
    },
    homeCard: {
      gap: 18,
      padding: 16,
      borderRadius: 24,
      borderWidth: 1,
      overflow: 'hidden',
      elevation: 2,
      shadowColor: '#173C55',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.07,
      shadowRadius: 10,
    },
    homeWave: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      height: 90,
    },
    homeTopRow: { gap: 12 },
    homeIcon: {
      width: 56,
      height: 56,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      flexShrink: 0,
    },
    homeDetails: { gap: 4 },
    homeName: { flex: 0, fontSize: 20, lineHeight: 30 },
    homeServiceTitle: { fontSize: 16, lineHeight: 25 },
    homeFavorite: { backgroundColor: colors.surfaceLow, borderRadius: 24 },
    homeActions: { flexWrap: 'wrap', alignItems: 'center', gap: 10 },
    categoryBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: 22,
      paddingHorizontal: 12,
      paddingVertical: 6,
      marginEnd: 'auto',
      maxWidth: '100%',
    },
    categoryLabel: {
      ...typography.caption,
      color: colors.primaryDark,
      flexShrink: 1,
      writingDirection: 'rtl',
    },
    actionDivider: {
      height: 24,
      width: 1,
      backgroundColor: colors.border,
      marginHorizontal: 4,
    },
    homeContact: {
      flex: 0,
      ...(Platform.OS === 'web' ? { flexBasis: 48, flexShrink: 0 } : {}),
      width: 48,
      height: 48,
      borderRadius: 18,
      paddingHorizontal: 0,
    },
    managementActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    illustratedCard: {
      padding: 0,
      minHeight: 156,
      overflow: 'hidden',
      borderColor: colors.border,
    },
    illustratedContent: {
      padding: spacing.sm + spacing.xs,
      gap: spacing.sm,
      minWidth: 0,
    },
    photoBackdrop: { position: 'relative', width: '100%', height: 150 },
    photo: {
      position: 'absolute',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
    },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
    header: { flex: 1, minWidth: 0, gap: 6 },
    callEnabled: { backgroundColor: colors.actionBackground, opacity: 1 },
    whatsappEnabled: { backgroundColor: colors.surfaceContainer, opacity: 1 },
    topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    details: { flex: 1, minWidth: 0, gap: 0, alignItems: 'stretch' },
    name: {
      ...typography.title,
      flex: 1,
      minWidth: 0,
      color: colors.textPrimary,
      textAlign: 'auto',
      writingDirection: 'rtl',
    },
    serviceTitle: {
      ...typography.body,
      lineHeight: 24,
      color: colors.primaryDark,
      textAlign: 'auto',
      writingDirection: 'rtl',
    },
    addressRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    address: {
      ...typography.caption,
      flexShrink: 1,
      color: colors.muted,
      textAlign: 'auto',
      writingDirection: 'rtl',
    },
    demoBadge: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: 12,
      backgroundColor: colors.surfaceLow,
    },
    demoBadgeText: {
      ...typography.caption,
      color: colors.primaryDark,
      writingDirection: 'rtl',
    },
    actions: { flexDirection: 'row', gap: spacing.sm },
    actionDisabled: {
      minHeight: 48,
      paddingVertical: 6,
      paddingHorizontal: 8,
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.xs,
      borderRadius: 12,
      backgroundColor: colors.surfaceLow,
      opacity: 0.8,
    },
    actionDisabledText: {
      flexShrink: 1,
      textAlign: 'center',
      ...typography.caption,
      color: colors.muted,
      writingDirection: 'rtl',
    },
    pressed: { opacity: 0.8 },
  });
