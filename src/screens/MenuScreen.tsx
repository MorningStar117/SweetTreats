import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ProductCard } from '../components/ProductCard';
import { useCart } from '../context/CartContext';
import { fetchProducts } from '../services/bakeryService';
import { Colors, Radius, Spacing } from '../theme/colors';
import { CATEGORIES, Product, ProductCategory } from '../types';
import { formatCurrency } from '../utils/format';

type FilterCategory = 'All' | ProductCategory;
const FILTER_OPTIONS: FilterCategory[] = ['All', ...CATEGORIES];

export function MenuScreen() {
  const { addItem, getItemQuantity, updateQuantity } = useCart();

  const [products, setProducts] = useState<Product[]>([]);
  const [fromDemo, setFromDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalQty, setModalQty] = useState(1);

  const loadCatalog = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetchProducts(false);
      setProducts(res.products);
      setFromDemo(res.fromDemo);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load bakery menu.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog(false);
  }, [loadCatalog]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      const matchesCat =
        selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, selectedCategory, searchQuery]);

  const openDetail = (product: Product) => {
    setSelectedProduct(product);
    setModalQty(1);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>Freshly Baked Daily</Text>
          <Text style={styles.heading}>SweetTreats</Text>
        </View>
      </View>

      {fromDemo ? (
        <View style={styles.demoBanner}>
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={Colors.primaryDark}
          />
          <Text style={styles.demoText}>
            Preview mode: add your Supabase keys in .env to load live catalog & orders.
          </Text>
        </View>
      ) : null}

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search cakes, slices, cupcakes..."
          placeholderTextColor={Colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery ? (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.categoriesWrap}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTER_OPTIONS}
          keyExtractor={(item) => item}
          contentContainerStyle={styles.categoriesList}
          renderItem={({ item }) => {
            const active = selectedCategory === item;
            return (
              <TouchableOpacity
                onPress={() => setSelectedCategory(item)}
                style={[styles.catPill, active && styles.catPillActive]}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>
                  {item}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Warming up the display case...</Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.centered}>
          <Ionicons name="alert-circle-outline" size={40} color={Colors.danger} />
          <Text style={styles.errorText}>{errorMsg}</Text>
          <TouchableOpacity
            onPress={() => loadCatalog(false)}
            style={styles.retryBtn}
          >
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadCatalog(true)}
              tintColor={Colors.primary}
            />
          }
          renderItem={({ item }) => {
            const qty = getItemQuantity(item.id);
            return (
              <ProductCard
                product={item}
                quantityInCart={qty}
                onPress={() => openDetail(item)}
                onAdd={() => addItem(item, 1)}
                onIncrement={() => updateQuantity(item.id, qty + 1)}
                onDecrement={() => updateQuantity(item.id, qty - 1)}
              />
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="cafe-outline" size={44} color={Colors.primaryLight} />
              <Text style={styles.emptyTitle}>No treats matched your filter</Text>
              <Text style={styles.emptySub}>
                Try selecting another baking category or clearing your search.
              </Text>
            </View>
          }
        />
      )}

      {/* Product Detail Modal */}
      <Modal
        visible={Boolean(selectedProduct)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedProduct(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {selectedProduct ? (
              <>
                <View style={styles.modalImgWrap}>
                  {selectedProduct.image_url ? (
                    <Image
                      source={{ uri: selectedProduct.image_url }}
                      style={styles.modalImg}
                    />
                  ) : (
                    <View style={styles.modalImgPlaceholder}>
                      <Ionicons
                        name="ice-cream-outline"
                        size={52}
                        color={Colors.primary}
                      />
                    </View>
                  )}
                  <TouchableOpacity
                    onPress={() => setSelectedProduct(null)}
                    style={styles.modalClose}
                  >
                    <Ionicons name="close" size={20} color={Colors.text} />
                  </TouchableOpacity>
                </View>

                <View style={styles.modalBody}>
                  <View style={styles.modalCatPill}>
                    <Text style={styles.modalCatText}>
                      {selectedProduct.category}
                    </Text>
                  </View>
                  <Text style={styles.modalTitle}>{selectedProduct.name}</Text>
                  <Text style={styles.modalPrice}>
                    {formatCurrency(selectedProduct.price)}
                  </Text>
                  <Text style={styles.modalDesc}>
                    {selectedProduct.description ||
                      'Handcrafted with sweet cream butter and delicate pastel frosting.'}
                  </Text>

                  <View style={styles.modalActions}>
                    <View style={styles.qtyBox}>
                      <TouchableOpacity
                        onPress={() => setModalQty((q) => Math.max(1, q - 1))}
                        style={styles.qtyBtn}
                      >
                        <Ionicons name="remove" size={18} color={Colors.primaryDark} />
                      </TouchableOpacity>
                      <Text style={styles.qtyValue}>{modalQty}</Text>
                      <TouchableOpacity
                        onPress={() => setModalQty((q) => q + 1)}
                        style={styles.qtyBtn}
                      >
                        <Ionicons name="add" size={18} color={Colors.primaryDark} />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      onPress={() => {
                        addItem(selectedProduct, modalQty);
                        setSelectedProduct(null);
                      }}
                      style={styles.modalAddBtn}
                    >
                      <Text style={styles.modalAddText}>
                        Add • {formatCurrency(selectedProduct.price * modalQty)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heading: {
    fontSize: 28,
    fontWeight: '900',
    color: Colors.text,
  },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  demoText: {
    flex: 1,
    fontSize: 12,
    color: Colors.primaryDark,
    fontWeight: '600',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    marginHorizontal: Spacing.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.text,
    padding: 0,
  },
  categoriesWrap: {
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  categoriesList: {
    paddingHorizontal: Spacing.lg,
    gap: 8,
  },
  catPill: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: Radius.full,
  },
  catPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  catTextActive: {
    color: Colors.white,
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: 10,
  },
  loadingText: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    color: Colors.danger,
    textAlign: 'center',
    fontSize: 14,
  },
  retryBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  retryText: {
    color: Colors.white,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 50,
    paddingHorizontal: Spacing.lg,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(59, 29, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  modalImgWrap: {
    position: 'relative',
    width: '100%',
    height: 240,
    backgroundColor: Colors.surfaceSoft,
  },
  modalImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  modalImgPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalClose: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  modalCatPill: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.surfaceSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    marginBottom: 8,
  },
  modalCatText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.text,
  },
  modalPrice: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.primary,
    marginTop: 4,
    marginBottom: 10,
  },
  modalDesc: {
    fontSize: 14,
    lineHeight: 21,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
  },
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSoft,
    borderRadius: Radius.full,
    padding: 5,
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  qtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
    minWidth: 20,
    textAlign: 'center',
  },
  modalAddBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 15,
    alignItems: 'center',
  },
  modalAddText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
});
