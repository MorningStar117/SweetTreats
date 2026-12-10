import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { AuthPromptModal } from '../components/AuthPromptModal';
import { ReceiptModal } from '../components/ReceiptModal';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { fetchStoreSettings, placeOrder } from '../services/bakeryService';
import { Colors, Radius, Spacing } from '../theme/colors';
import { Order, PAYMENT_METHODS, PaymentMethod } from '../types';
import { formatCurrency } from '../utils/format';

const DELIVERY_FEE = 3.5;

export function CartScreen() {
  const navigation = useNavigation<any>();
  const { user, profile } = useAuth();
  const { items, subtotal, updateQuantity, removeItem, clearCart } = useCart();

  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [pendingCheckoutAfterAuth, setPendingCheckoutAfterAuth] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Mobile Money');
  const [paymentReference, setPaymentReference] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState<'Delivery' | 'Pickup'>('Delivery');
  const [deliveryFee, setDeliveryFee] = useState(DELIVERY_FEE);
  const [placingOrder, setPlacingOrder] = useState(false);

  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);

  useEffect(() => {
    fetchStoreSettings()
      .then((settings) => {
        const fee = Number(settings.delivery_fee);
        if (Number.isFinite(fee) && fee >= 0) setDeliveryFee(fee);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (profile) {
      setCustomerName((prev) => prev || profile.full_name || '');
      setCustomerPhone((prev) => prev || profile.phone || '');
      setDeliveryAddress((prev) => prev || profile.delivery_address || '');
    }
  }, [profile]);

  useEffect(() => {
    if (user && pendingCheckoutAfterAuth) {
      setPendingCheckoutAfterAuth(false);
      setCheckoutVisible(true);
    }
  }, [user, pendingCheckoutAfterAuth]);

  const handleCheckoutPress = () => {
    if (items.length === 0) return;

    if (!user) {
      setPendingCheckoutAfterAuth(true);
      setAuthModalVisible(true);
      return;
    }

    setCheckoutVisible(true);
  };

  const selectedPaymentMeta = PAYMENT_METHODS.find((m) => m.id === paymentMethod)!;
  const checkoutDeliveryFee = fulfillmentType === 'Pickup' ? 0 : deliveryFee;

  const handlePlaceOrder = async () => {
    if (!user) {
      setCheckoutVisible(false);
      setPendingCheckoutAfterAuth(true);
      setAuthModalVisible(true);
      return;
    }

    if (!customerName.trim()) {
      Alert.alert('Name Required', 'Please enter your full name for the order.');
      return;
    }
    if (!customerPhone.trim()) {
      Alert.alert('Phone Required', 'Please enter a contact phone number.');
      return;
    }
    if (fulfillmentType === 'Delivery' && !deliveryAddress.trim()) {
      Alert.alert('Address Required', 'Please enter a delivery address.');
      return;
    }
    if (paymentMethod !== 'Cash' && !paymentReference.trim()) {
      Alert.alert(
        'Payment Reference Needed',
        `Please enter your ${paymentMethod} reference or transaction ID so we can verify your payment.`
      );
      return;
    }

    setPlacingOrder(true);
    try {
      const order = await placeOrder({
        userId: user.id,
        customerName,
        customerPhone,
        deliveryAddress,
        paymentMethod,
        paymentReference,
        notes,
        items,
        deliveryFee: fulfillmentType === 'Pickup' ? 0 : deliveryFee,
        fulfillmentType,
      });
      clearCart();
      setPaymentReference('');
      setNotes('');
      setCheckoutVisible(false);
      setCompletedOrder(order);
    } catch (err) {
      Alert.alert(
        'Order Failed',
        err instanceof Error ? err.message : 'Could not submit your order.'
      );
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.heading}>Your Basket</Text>
        {items.length > 0 ? (
          <TouchableOpacity onPress={clearCart}>
            <Text style={styles.clearText}>Clear All</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIcon}>
            <Ionicons name="bag-handle-outline" size={44} color={Colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Your basket is empty</Text>
          <Text style={styles.emptySub}>
            Explore our cakes, cake slices, and cupcakes and add your favorites!
          </Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('Menu')}
            style={styles.browseBtn}
          >
            <Text style={styles.browseBtnText}>Browse Bakery</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <FlatList
            data={items}
            keyExtractor={(item) => item.product.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <View style={styles.cartCard}>
                {item.product.image_url ? (
                  <Image
                    source={{ uri: item.product.image_url }}
                    style={styles.thumb}
                  />
                ) : (
                  <View style={styles.thumbPlaceholder}>
                    <Ionicons
                      name="ice-cream-outline"
                      size={24}
                      color={Colors.primary}
                    />
                  </View>
                )}

                <View style={styles.cartInfo}>
                  <Text style={styles.cartTitle} numberOfLines={1}>
                    {item.product.name}
                  </Text>
                  <Text style={styles.cartCat}>{item.product.category}</Text>
                  <Text style={styles.cartPrice}>
                    {formatCurrency(item.product.price * item.quantity)}
                  </Text>
                </View>

                <View style={styles.cartActions}>
                  <TouchableOpacity
                    onPress={() => removeItem(item.product.id)}
                    style={styles.trashBtn}
                  >
                    <Ionicons name="trash-outline" size={16} color={Colors.danger} />
                  </TouchableOpacity>

                  <View style={styles.stepper}>
                    <TouchableOpacity
                      onPress={() =>
                        updateQuantity(item.product.id, item.quantity - 1)
                      }
                      style={styles.stepBtn}
                    >
                      <Ionicons name="remove" size={15} color={Colors.primaryDark} />
                    </TouchableOpacity>
                    <Text style={styles.stepQty}>{item.quantity}</Text>
                    <TouchableOpacity
                      onPress={() =>
                        updateQuantity(item.product.id, item.quantity + 1)
                      }
                      style={styles.stepBtn}
                    >
                      <Ionicons name="add" size={15} color={Colors.primaryDark} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          />

          <View style={styles.summaryBar}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={styles.summaryVal}>{formatCurrency(subtotal)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Delivery</Text>
              <Text style={styles.summaryVal}>{formatCurrency(checkoutDeliveryFee)}</Text>
            </View>
            <View style={[styles.summaryRow, { marginTop: 4, marginBottom: 12 }]}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalVal}>
                {formatCurrency(subtotal + checkoutDeliveryFee)}
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleCheckoutPress}
              style={styles.checkoutBtn}
            >
              <Text style={styles.checkoutBtnText}>
                {user ? 'Complete Order' : 'Sign In to Complete Order'}
              </Text>
              <Ionicons name="arrow-forward" size={18} color={Colors.white} />
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Auth Gate Modal */}
      <AuthPromptModal
        visible={authModalVisible}
        subtitle="Please log in or create an account to complete your order and receive your digital receipt."
        onClose={() => {
          setAuthModalVisible(false);
          setPendingCheckoutAfterAuth(false);
        }}
        onAuthenticated={() => {
          setAuthModalVisible(false);
          setPendingCheckoutAfterAuth(false);
          setCheckoutVisible(true);
        }}
      />

      {/* Checkout & 3 Payment Methods Modal */}
      <Modal
        visible={checkoutVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setCheckoutVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.checkoutSheet}>
            <View style={styles.checkoutHeader}>
              <Text style={styles.checkoutTitle}>Checkout & Payment</Text>
              <TouchableOpacity
                onPress={() => setCheckoutVisible(false)}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.sectionLabel}>Fulfillment</Text>

              <View style={styles.fulfillmentRow}>
                {(['Delivery', 'Pickup'] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    onPress={() => setFulfillmentType(type)}
                    style={[styles.fulfillmentOption, fulfillmentType === type && styles.fulfillmentOptionActive]}
                  >
                    <Text style={[styles.fulfillmentText, fulfillmentType === type && styles.fulfillmentTextActive]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.sectionLabel}>Delivery Details</Text>

              <Text style={styles.inputLabel}>Full Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="Your full name"
                placeholderTextColor={Colors.textMuted}
                value={customerName}
                onChangeText={setCustomerName}
              />

              <Text style={styles.inputLabel}>Phone Number *</Text>
              <TextInput
                style={styles.input}
                placeholder="Contact phone number"
                placeholderTextColor={Colors.textMuted}
                keyboardType="phone-pad"
                value={customerPhone}
                onChangeText={setCustomerPhone}
              />

              <Text style={styles.inputLabel}>
                {fulfillmentType === 'Delivery' ? 'Delivery Address *' : 'Pickup Name / Reference'}
              </Text>
              <TextInput
                style={styles.input}
                placeholder={fulfillmentType === 'Delivery' ? 'Street, apartment, city' : 'Name for bakery pickup'}
                placeholderTextColor={Colors.textMuted}
                value={deliveryAddress}
                onChangeText={setDeliveryAddress}
              />

              <Text style={styles.inputLabel}>Cake / Order Notes (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Custom cake message, allergies, delivery time..."
                placeholderTextColor={Colors.textMuted}
                value={notes}
                onChangeText={setNotes}
              />

              <Text style={[styles.sectionLabel, { marginTop: Spacing.lg }]}>
                Choose Payment Option
              </Text>

              {PAYMENT_METHODS.map((method) => {
                const selected = paymentMethod === method.id;
                return (
                  <TouchableOpacity
                    key={method.id}
                    onPress={() => setPaymentMethod(method.id)}
                    style={[
                      styles.paymentCard,
                      selected && styles.paymentCardActive,
                    ]}
                  >
                    <View
                      style={[
                        styles.paymentIconWrap,
                        selected && styles.paymentIconWrapActive,
                      ]}
                    >
                      <Ionicons
                        name={method.icon}
                        size={22}
                        color={selected ? Colors.white : Colors.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.paymentTitle}>{method.title}</Text>
                      <Text style={styles.paymentSub}>{method.subtitle}</Text>
                    </View>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={selected ? Colors.primary : Colors.textMuted}
                    />
                  </TouchableOpacity>
                );
              })}

              <View style={styles.instructionBox}>
                <Text style={styles.instructionTitle}>
                  {selectedPaymentMeta.title} Instructions
                </Text>
                <Text style={styles.instructionText}>
                  {selectedPaymentMeta.instructions}
                </Text>

                {paymentMethod !== 'Cash' ? (
                  <>
                    <Text style={styles.inputLabel}>
                      {paymentMethod === 'Bank payment'
                        ? 'Bank Transfer Reference *'
                        : 'Mobile Money Transaction ID / Number *'}
                    </Text>
                    <TextInput
                      style={styles.input}
                      placeholder={
                        paymentMethod === 'Bank payment'
                          ? 'e.g. TXN-994821'
                          : 'e.g. MM-883412 or 077...'
                      }
                      placeholderTextColor={Colors.textMuted}
                      value={paymentReference}
                      onChangeText={setPaymentReference}
                    />
                  </>
                ) : null}
              </View>

              <View style={styles.finalTotalBox}>
                <Text style={styles.finalTotalLabel}>Total Payable</Text>
                <Text style={styles.finalTotalVal}>
                  {formatCurrency(subtotal + checkoutDeliveryFee)}
                </Text>
              </View>

              <TouchableOpacity
                onPress={handlePlaceOrder}
                disabled={placingOrder}
                style={[styles.placeOrderBtn, placingOrder && { opacity: 0.7 }]}
              >
                {placingOrder ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.placeOrderText}>
                    Confirm Order ({paymentMethod})
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Receipt Preview After Order */}
      <ReceiptModal
        order={completedOrder}
        visible={Boolean(completedOrder)}
        onClose={() => setCompletedOrder(null)}
      />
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
    paddingVertical: Spacing.md,
  },
  heading: {
    fontSize: 26,
    fontWeight: '900',
    color: Colors.text,
  },
  clearText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.danger,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  emptyIcon: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: Colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
  },
  emptySub: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: Spacing.lg,
  },
  browseBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: Radius.full,
  },
  browseBtnText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 15,
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  cartCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    marginBottom: 12,
    gap: 12,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSoft,
  },
  thumbPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartInfo: {
    flex: 1,
  },
  cartTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  cartCat: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  cartPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primaryDark,
    marginTop: 6,
  },
  cartActions: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 70,
  },
  trashBtn: {
    padding: 4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSoft,
    borderRadius: Radius.full,
    padding: 3,
    gap: 8,
  },
  stepBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepQty: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.text,
  },
  summaryBar: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  summaryLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  summaryVal: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  totalLabel: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.text,
  },
  totalVal: {
    fontSize: 19,
    fontWeight: '900',
    color: Colors.primaryDark,
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 15,
  },
  checkoutBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(59, 29, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  checkoutSheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
    maxHeight: '92%',
  },
  checkoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  checkoutTitle: {
    fontSize: 21,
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
  sectionLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.primaryDark,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
    marginTop: 8,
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
  paymentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  paymentCardActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surfaceTint,
  },
  paymentIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentIconWrapActive: {
    backgroundColor: Colors.primary,
  },
  paymentTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  paymentSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  instructionBox: {
    backgroundColor: Colors.surfaceSoft,
    borderRadius: Radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    marginTop: 4,
  },
  instructionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primaryDark,
    marginBottom: 4,
  },
  instructionText: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.text,
  },
  fulfillmentRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.md,
  },
  fulfillmentOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
  },
  fulfillmentOptionActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  fulfillmentText: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '800',
  },
  fulfillmentTextActive: {
    color: Colors.white,
  },
  finalTotalBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  finalTotalLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  finalTotalVal: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.primaryDark,
  },
  placeOrderBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  placeOrderText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
});
