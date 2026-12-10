import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import {
  createProduct,
  deleteProduct,
  fetchAllOrders,
  fetchProducts,
  updateOrderStatus,
  updateProduct,
  uploadProductImage,
} from '../services/bakeryService';
import { Colors, Radius, Spacing } from '../theme/colors';
import {
  CATEGORIES,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductCategory,
} from '../types';
import { formatCurrency, formatOrderDate } from '../utils/format';

const PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'paid', 'cash_on_delivery'];

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'baking',
  'ready',
  'delivered',
  'cancelled',
];

export function AdminScreen() {
  const [activeTab, setActiveTab] = useState<'products' | 'orders'>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [orderSearch, setOrderSearch] = useState('');

  // Add / Edit Product Modal State
  const [editorVisible, setEditorVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Cakes');
  const [priceText, setPriceText] = useState('');
  const [stockText, setStockText] = useState('');
  const [variantsText, setVariantsText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, ordersRes] = await Promise.all([
        fetchProducts(true),
        fetchAllOrders(),
      ]);
      setProducts(prodRes.products);
      setOrders(ordersRes);
    } catch (err) {
      Alert.alert(
        'Admin Load Error',
        err instanceof Error ? err.message : 'Unable to load admin data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAdminData();
    }, [loadAdminData])
  );

  const openCreateModal = () => {
    setEditingProduct(null);
    setName('');
    setDescription('');
    setCategory('Cakes');
    setPriceText('');
    setStockText('');
    setVariantsText('');
    setImageUrl('');
    setIsAvailable(true);
    setEditorVisible(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setName(product.name);
    setDescription(product.description);
    setCategory(product.category);
    setPriceText(String(product.price));
    setStockText(product.stock_quantity == null ? '' : String(product.stock_quantity));
    setVariantsText((product.variants ?? []).map((variant) => variant.label).join(', '));
    setImageUrl(product.image_url ?? '');
    setIsAvailable(product.is_available);
    setEditorVisible(true);
  };

  const handlePickAndUploadImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Permission Needed',
        'Please allow photo library access to upload bakery item photos.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
      base64: true,
    });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];

    if (!asset.base64) {
      Alert.alert('Upload Error', 'Could not read image data for upload.');
      return;
    }

    setUploadingImage(true);
    try {
      const publicUrl = await uploadProductImage(
        asset.base64,
        asset.mimeType ?? 'image/jpeg'
      );
      setImageUrl(publicUrl);
    } catch (err) {
      Alert.alert(
        'Upload Failed',
        err instanceof Error ? err.message : 'Could not upload image.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async () => {
    const parsedPrice = Number(priceText);
    if (!name.trim()) {
      Alert.alert('Name Required', 'Please enter a product name.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      Alert.alert('Invalid Price', 'Please enter a valid non-negative price.');
      return;
    }

    const stockQuantity = stockText.trim() === ''
      ? null
      : Number(stockText);
    if (stockQuantity !== null && (!Number.isInteger(stockQuantity) || stockQuantity < 0)) {
      Alert.alert('Invalid Stock', 'Stock must be a whole number or left blank for unlimited.');
      return;
    }

    setSavingProduct(true);
    try {
      const payload = {
        name,
        description,
        category,
        price: parsedPrice,
        image_url: imageUrl.trim() ? imageUrl.trim() : null,
        is_available: isAvailable,
        stock_quantity: stockQuantity,
        variants: variantsText
          .split(',')
          .map((label) => label.trim())
          .filter(Boolean)
          .map((label) => ({ label })),
      };

      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
      } else {
        await createProduct(payload);
      }

      setEditorVisible(false);
      await loadAdminData();
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Could not save product.'
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = (product: Product) => {
    Alert.alert(
      'Delete Item',
      `Are you sure you want to remove "${product.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteProduct(product.id);
              await loadAdminData();
            } catch (err) {
              Alert.alert(
                'Delete Failed',
                err instanceof Error ? err.message : 'Could not delete item.'
              );
            }
          },
        },
      ]
    );
  };

  const filteredOrders = useMemo(() => {
    const query = orderSearch.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter((order) =>
      order.receipt_number.toLowerCase().includes(query)
      || order.customer_name.toLowerCase().includes(query)
      || order.customer_phone.toLowerCase().includes(query)
      || order.order_status.toLowerCase().includes(query)
    );
  }, [orders, orderSearch]);

  const metrics = useMemo(() => ({
    pending: orders.filter((order) => ['pending', 'confirmed', 'baking', 'ready'].includes(order.order_status)).length,
    lowStock: products.filter((product) => product.stock_quantity != null && product.stock_quantity <= 5).length,
    sales: orders
      .filter((order) => order.order_status !== 'cancelled')
      .reduce((sum, order) => sum + order.total_amount, 0),
  }), [orders, products]);

  const handleAdvanceOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await updateOrderStatus(order.id, nextStatus);
      await loadAdminData();
    } catch (err) {
      Alert.alert(
        'Status Update Failed',
        err instanceof Error ? err.message : 'Could not update order status.'
      );
    }
  };

  const handlePaymentStatus = async (order: Order, nextStatus: PaymentStatus) => {
    try {
      await updateOrderStatus(order.id, order.order_status, nextStatus);
      await loadAdminData();
    } catch (err) {
      Alert.alert('Payment Update Failed', err instanceof Error ? err.message : 'Could not update payment.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>Bakery Management</Text>
          <Text style={styles.heading}>Admin Studio</Text>
        </View>
        {activeTab === 'products' ? (
          <TouchableOpacity onPress={openCreateModal} style={styles.newBtn}>
            <Ionicons name="add" size={18} color={Colors.white} />
            <Text style={styles.newBtnText}>New Upload</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          onPress={() => setActiveTab('products')}
          style={[styles.tabBtn, activeTab === 'products' && styles.tabBtnActive]}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'products' && styles.tabTextActive,
            ]}
          >
            Uploads & Pricing ({products.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setActiveTab('orders')}
          style={[styles.tabBtn, activeTab === 'orders' && styles.tabBtnActive]}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'orders' && styles.tabTextActive,
            ]}
          >
            Orders ({orders.length})
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricCard}><Text style={styles.metricValue}>{metrics.pending}</Text><Text style={styles.metricLabel}>Active orders</Text></View>
        <View style={styles.metricCard}><Text style={styles.metricValue}>{metrics.lowStock}</Text><Text style={styles.metricLabel}>Low stock</Text></View>
        <View style={styles.metricCard}><Text style={styles.metricValue}>{formatCurrency(metrics.sales)}</Text><Text style={styles.metricLabel}>Sales</Text></View>
      </View>

      {activeTab === 'orders' ? (
        <View style={styles.adminSearchWrap}>
          <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.adminSearchInput}
            value={orderSearch}
            onChangeText={setOrderSearch}
            placeholder="Search receipt, customer, phone..."
            placeholderTextColor={Colors.textMuted}
          />
          {orderSearch ? (
            <TouchableOpacity onPress={() => setOrderSearch('')}>
              <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={loadAdminData}
            tintColor={Colors.primary}
          />
        }
      >
        {activeTab === 'products' ? (
          products.map((item) => (
            <View key={item.id} style={styles.productRow}>
              {item.image_url ? (
                <Image source={{ uri: item.image_url }} style={styles.thumb} />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Ionicons
                    name="ice-cream-outline"
                    size={24}
                    color={Colors.primary}
                  />
                </View>
              )}

              <View style={styles.productInfo}>
                <Text style={styles.productTitle} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.productMeta}>
                  {item.category} •{' '}
                  {item.is_available ? 'Visible in menu' : 'Hidden'}
                </Text>
                <Text style={styles.productPrice}>
                  {formatCurrency(item.price)}
                </Text>
              </View>

              <View style={styles.rowActions}>
                <TouchableOpacity
                  onPress={() => openEditModal(item)}
                  style={styles.editBtn}
                >
                  <Ionicons
                    name="create-outline"
                    size={18}
                    color={Colors.primaryDark}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleDeleteProduct(item)}
                  style={styles.delBtn}
                >
                  <Ionicons name="trash-outline" size={18} color={Colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        ) : filteredOrders.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No customer orders yet.</Text>
          </View>
        ) : (
          filteredOrders.map((order) => (
            <View key={order.id} style={styles.orderCard}>
              <View style={styles.orderTop}>
                <View>
                  <Text style={styles.orderReceipt}>#{order.receipt_number}</Text>
                  <Text style={styles.orderDate}>
                    {formatOrderDate(order.created_at)}
                  </Text>
                </View>
                <Text style={styles.orderAmount}>
                  {formatCurrency(order.total_amount)}
                </Text>
              </View>

              <Text style={styles.orderCustomer}>
                {order.customer_name} • {order.customer_phone}
              </Text>
              <Text style={styles.orderAddress}>{order.delivery_address}</Text>
              <Text style={styles.orderPayment}>
                Payment: {order.payment_method}
                {order.payment_reference ? ` (Ref: ${order.payment_reference})` : ''}
              </Text>

              <View style={styles.statusChips}>
                {PAYMENT_STATUSES.map((status) => {
                  const active = order.payment_status === status;
                  return (
                    <TouchableOpacity
                      key={status}
                      onPress={() => handlePaymentStatus(order, status)}
                      style={[styles.statusChip, active && styles.statusChipActive]}
                    >
                      <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>
                        Pay: {status.replace('_', ' ')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.statusChips}>
                {ORDER_STATUSES.map((status) => {
                  const active = order.order_status === status;
                  return (
                    <TouchableOpacity
                      key={status}
                      onPress={() => handleAdvanceOrderStatus(order, status)}
                      style={[
                        styles.statusChip,
                        active && styles.statusChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusChipText,
                          active && styles.statusChipTextActive,
                        ]}
                      >
                        {status}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Add / Edit Bakery Item Modal */}
      <Modal
        visible={editorVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setEditorVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingProduct ? 'Edit Bakery Item' : 'Add New Bakery Upload'}
              </Text>
              <TouchableOpacity
                onPress={() => setEditorVisible(false)}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Image Picker Preview */}
              <View style={styles.imagePreviewBox}>
                {imageUrl ? (
                  <Image source={{ uri: imageUrl }} style={styles.previewImg} />
                ) : (
                  <View style={styles.previewPlaceholder}>
                    <Ionicons
                      name="image-outline"
                      size={38}
                      color={Colors.primary}
                    />
                    <Text style={styles.previewHint}>No photo uploaded yet</Text>
                  </View>
                )}
              </View>

              <TouchableOpacity
                onPress={handlePickAndUploadImage}
                disabled={uploadingImage}
                style={styles.uploadBtn}
              >
                {uploadingImage ? (
                  <ActivityIndicator color={Colors.primaryDark} />
                ) : (
                  <>
                    <Ionicons
                      name="cloud-upload-outline"
                      size={18}
                      color={Colors.primaryDark}
                    />
                    <Text style={styles.uploadBtnText}>
                      Upload Photo from Gallery
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <Text style={styles.label}>Or Paste Image URL</Text>
              <TextInput
                style={styles.input}
                placeholder="https://..."
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                value={imageUrl}
                onChangeText={setImageUrl}
              />

              <Text style={styles.label}>Category *</Text>
              <View style={styles.catRow}>
                {CATEGORIES.map((cat) => {
                  const selected = category === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[
                        styles.catChip,
                        selected && styles.catChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          selected && styles.catChipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Item Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Pink Velvet Cupcake Box"
                placeholderTextColor={Colors.textMuted}
                value={name}
                onChangeText={setName}
              />

              <Text style={styles.label}>Price (ZMW) *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 24.50"
                placeholderTextColor={Colors.textMuted}
                keyboardType="decimal-pad"
                value={priceText}
                onChangeText={setPriceText}
              />

              <Text style={styles.label}>Stock Quantity</Text>
              <TextInput
                style={styles.input}
                placeholder="Leave blank for unlimited"
                placeholderTextColor={Colors.textMuted}
                keyboardType="number-pad"
                value={stockText}
                onChangeText={setStockText}
              />

              <Text style={styles.label}>Variants (comma separated)</Text>
              <TextInput
                style={styles.input}
                placeholder="Small, Medium, Large"
                placeholderTextColor={Colors.textMuted}
                value={variantsText}
                onChangeText={setVariantsText}
              />

              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Describe flavors, frosting, and portion size..."
                placeholderTextColor={Colors.textMuted}
                multiline
                value={description}
                onChangeText={setDescription}
              />

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Available for customers</Text>
                <Switch
                  value={isAvailable}
                  onValueChange={setIsAvailable}
                  trackColor={{
                    false: Colors.borderStrong,
                    true: Colors.primary,
                  }}
                  thumbColor={Colors.white}
                />
              </View>

              <TouchableOpacity
                onPress={handleSaveProduct}
                disabled={savingProduct}
                style={[styles.saveBtn, savingProduct && { opacity: 0.7 }]}
              >
                {savingProduct ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {editingProduct ? 'Save Changes & Pricing' : 'Publish Item'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
  },
  heading: {
    fontSize: 26,
    fontWeight: '900',
    color: Colors.text,
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  newBtnText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 13,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  metricCard: {
    flex: 1,
    minHeight: 66,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '900',
    color: Colors.text,
  },
  metricLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  adminSearchWrap: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    paddingHorizontal: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
  },
  adminSearchInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
  },
  tabRow: {
    flexDirection: 'row',
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.surfaceSoft,
    borderRadius: Radius.full,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.full,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: Colors.primary,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: Colors.white,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSoft,
  },
  thumbPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfo: {
    flex: 1,
  },
  productTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  productMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  productPrice: {
    fontSize: 16,
    fontWeight: '900',
    color: Colors.primaryDark,
    marginTop: 4,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 8,
  },
  editBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  delBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  orderCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: 12,
  },
  orderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  orderReceipt: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  orderDate: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  orderAmount: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.primaryDark,
  },
  orderCustomer: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  orderAddress: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  orderPayment: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primaryDark,
    marginTop: 4,
    marginBottom: 10,
  },
  statusChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statusChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'capitalize',
  },
  statusChipTextActive: {
    color: Colors.white,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(59, 29, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
    maxHeight: '92%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.text,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  imagePreviewBox: {
    width: '100%',
    height: 165,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    marginBottom: 10,
  },
  previewImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  previewPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  previewHint: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.full,
    paddingVertical: 11,
    marginBottom: 8,
  },
  uploadBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
    marginTop: 10,
    marginBottom: 5,
  },
  input: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: Colors.text,
  },
  textArea: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  catRow: {
    flexDirection: 'row',
    gap: 8,
  },
  catChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  catChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  catChipTextActive: {
    color: Colors.white,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
});
