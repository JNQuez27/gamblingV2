import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SectionList,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import BackHeader from '@/components/ui/BackHeader';
import { usePrices, type LocalPrice } from '@/hooks/usePrices';
import PlacePicker from '@/components/ui/PlacePicker';
import { useAppContext } from '@/hooks/useAppContext';
import {
  PRICE_ITEMS,
  PRICE_GROUPS,
  priceItemIcon,
  sourceShort,
  pesoPrice,
  type PriceGroup,
  type PriceItem,
} from '@/constants/priceItems';
import { IconMapPin, IconSearch, IconX } from '@/components/ui/icons';

type Row = { item: PriceItem; p: LocalPrice };
type Filter = 'All' | PriceGroup;

// Price list: what everyday goods cost in the town the user chose (PlacePicker;
// falls back to province / region / national - see usePrices). Same live data
// as "What's the bet really worth?"; this screen lets people browse it.
export default function PriceListScreen() {
  const prices = usePrices();
  const { isOffline } = useAppContext();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [picking, setPicking] = useState(false);

  // Rows with a known price, filtered by chip + search, grouped by category.
  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows: Row[] = PRICE_ITEMS.flatMap((item) => {
      const p = prices.priceOf(item.key);
      if (!p) return [];
      if (filter !== 'All' && item.group !== filter) return [];
      if (q && !`${item.name} ${item.group}`.toLowerCase().includes(q)) return [];
      return [{ item, p }];
    });
    return PRICE_GROUPS.map((group) => ({ title: group, data: rows.filter((r) => r.item.group === group) })).filter(
      (s) => s.data.length > 0,
    );
  }, [prices.priceOf, query, filter]);

  const header = (
    <View>
      {/* Where these prices are for */}
      <View style={styles.placeCard}>
        <View style={styles.placeIcon}>
          <IconMapPin size={18} color={Colors.primaryDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.placeCaption}>Showing prices for</Text>
          <Text style={styles.placeName}>{prices.placeLabel}</Text>
        </View>
        <TouchableOpacity
          onPress={() => setPicking(true)}
          disabled={!prices.areas.length}
          style={styles.placeBtn}
          accessibilityRole="button"
          accessibilityLabel="Choose your town for local market prices"
        >
          <Text style={styles.placeBtnText}>{prices.isNational ? 'Choose my town' : 'Change'}</Text>
        </TouchableOpacity>
      </View>
      {isOffline && <Text style={styles.note}>You're offline - showing the last prices saved on this phone.</Text>}

      {/* Search */}
      <View style={styles.search}>
        <IconSearch size={18} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search rice, eggs, fish…"
          placeholderTextColor={Colors.textLight}
          returnKeyType="search"
          accessibilityLabel="Search items"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search">
            <IconX size={16} color={Colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Category chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {(['All', ...PRICE_GROUPS] as Filter[]).map((g) => {
          const on = filter === g;
          return (
            <TouchableOpacity
              key={g}
              onPress={() => setFilter(g)}
              style={[styles.chip, on && styles.chipOn]}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{g}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {!prices.ready && (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading local prices…</Text>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="Price list" subtitle="What everyday things cost around you" />

      <SectionList
        sections={sections}
        keyExtractor={(r) => r.item.key}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {section.title}
          </Text>
        )}
        renderItem={({ item: { item, p } }) => {
          const Icon = priceItemIcon(item.icon);
          // Price taken from a bigger area (town market doesn't sell it).
          const from = p.areaName !== prices.areaName && !prices.isNational ? ` · ${p.areaName}` : '';
          return (
            <View
              style={styles.row}
              accessible
              accessibilityLabel={`${item.name}, ${pesoPrice(p.price)} per ${item.per}. ${sourceShort(p)}${from}`}
            >
              <View style={styles.rowIcon}>
                <Icon size={18} color={Colors.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{item.name}</Text>
                <Text style={styles.rowMeta} numberOfLines={1}>
                  {sourceShort(p)}
                  {from}
                </Text>
              </View>
              <View style={styles.rowPriceWrap}>
                <Text style={styles.rowPrice}>{pesoPrice(p.price)}</Text>
                <Text style={styles.rowPer}>per {item.per}</Text>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          prices.ready ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>
                {query ? `Nothing matches "${query.trim()}"` : 'No prices in this category yet'}
              </Text>
              <Text style={styles.emptyText}>Try rice, eggs or fish - or pick another category.</Text>
              <TouchableOpacity
                onPress={() => {
                  setQuery('');
                  setFilter('All');
                }}
                style={styles.emptyBtn}
                accessibilityRole="button"
              >
                <Text style={styles.emptyBtnText}>Show all items</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
        ListFooterComponent={
          sections.length > 0 ? (
            <Text style={styles.footer}>
              Market prices are the average of the nearest public markets monitored by DA Bantay Presyo, or PSA's
              monthly survey. Fuel is the DOE's weekly common pump price. Your neighborhood store may differ a little.
            </Text>
          ) : null
        }
      />
      <PlacePicker
        visible={picking}
        areas={prices.areas}
        current={prices.area}
        onPick={(a) => {
          prices.chooseArea(a);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  list: { padding: 20, paddingBottom: 40 },

  placeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.bgCard,
    borderRadius: 18,
    padding: 14,
    shadowColor: '#22303e',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  placeIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#eef4fb', alignItems: 'center', justifyContent: 'center' },
  placeCaption: { fontSize: 12, color: Colors.textMuted },
  placeName: { fontSize: 15, fontWeight: '700', color: Colors.text, marginTop: 1 },
  placeBtn: { minHeight: 36, minWidth: 96, paddingHorizontal: 12, borderRadius: 18, backgroundColor: '#eef4fb', alignItems: 'center', justifyContent: 'center' },
  placeBtnText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  note: { fontSize: 12, color: '#a16207', marginTop: 8, lineHeight: 17 },

  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgCard,
  },
  searchInput: { flex: 1, fontSize: 15, color: Colors.text, paddingVertical: 10 },

  chips: { gap: 8, paddingVertical: 14 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgCard,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: Colors.primaryDark, borderColor: Colors.primaryDark },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.textMuted },
  chipTextOn: { color: Colors.white },

  loading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  loadingText: { fontSize: 13, color: Colors.textMuted },

  sectionTitle: { fontSize: 13, fontWeight: '700', color: Colors.textMuted, letterSpacing: 0.4, marginTop: 10, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
    minHeight: 56,
  },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#eef4fb', alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 15, fontWeight: '600', color: Colors.text },
  rowMeta: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  rowPriceWrap: { alignItems: 'flex-end' },
  rowPrice: { fontSize: 16, fontWeight: '800', color: Colors.primaryDark },
  rowPer: { fontSize: 11, color: Colors.textMuted, marginTop: 1 },

  empty: { alignItems: 'center', paddingVertical: 32, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: Colors.text, textAlign: 'center' },
  emptyText: { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  emptyBtn: { marginTop: 10, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: '#eef4fb', justifyContent: 'center' },
  emptyBtnText: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },

  footer: { fontSize: 12, color: Colors.textLight, lineHeight: 17, marginTop: 12, textAlign: 'center' },
});
