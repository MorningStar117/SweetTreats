import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { AuthPromptModal } from '../components/AuthPromptModal';
import { ReceiptModal } from '../components/ReceiptModal';
import { useAuth } from '../context/AuthContext';
import {
  cancelOwnOrder,
  fetchOrderNotifications,
  fetchUserOrders,
  markNotificationRead,
} from '../services/bakeryService';
import { Colors, Radius, Spacing } from '../theme/colors';
import { Order } from '../types';
import { formatCurrency, formatOrderDate } from '../utils/format';

export function ProfileScreen() {
  const {
    user,
    profile,
    isAdmin,
    signOut,
    updateProfile,
    refreshProfile,
    resetPassword,
    updatePassword,
  } = useAuth();

  const [authVisible, setAuthVisible] = useState(false);
  const [editingInfo, setEditingInfo] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<Order | null>(null);
  const [orderFilter, setOrderFilter] = useState('');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [password, setPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setPhone(profile.phone || '');
      setDeliveryAddress(profile.delivery_address || '');
    }
  }, [profile]);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      return;
    }
    setLoadingOrders(true);
    try {
      const [data, noticeData] = await Promise.all([
        fetchUserOrders(user.id),
        fetchOrderNotifications(user.id),
        refreshProfile(),
      ]);
      setOrders(data);
      setNotifications(noticeData);
    } catch (err) {
      console.warn('Could not load orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  }, [user, refreshProfile]);

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders])
  );

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    const result = await resetPassword(user.email);
    setPasswordMessage(result.error ?? 'Password reset email sent.');
  };

  const handlePasswordChange = async () => {
    if (password.length < 6) {
      setPasswordMessage('Password must be at least 6 characters.');
      return;
    }
    const result = await updatePassword(password);
    setPasswordMessage(result.error ?? 'Password updated.');
    if (!result.error) setPassword('');
  };

  const handleCancelOrder = async (order: Order) => {
    if (order.order_status === 'baking' || order.order_status === 'ready' || order.order_status === 'delivered') {
      Alert.alert('Cannot Cancel', 'This order has progressed too far to cancel.');
      return;
    }
    Alert.alert('Cancel Order', `Cancel receipt #${order.receipt_number}?`, [
      { text: 'Keep Order', style: 'cancel' },
      {
        text: 'Cancel Order',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelOwnOrder(order.id);
            await loadOrders();
          } catch (err) {
            Alert.alert('Cancellation Failed', err instanceof Error ? err.message : 'Could not cancel order.');
          }
        },
      },
    ]);
  };

  const handleSaveProfile = async () => {
    if (!fullName.trim()) {
      Alert.alert('Name Required', 'Full name cannot be empty.');
      return;
    }
    setSavingProfile(true);
    const res = await updateProfile({
      full_name: fullName,
      phone,
      delivery_address: deliveryAddress,
    });
    setSavingProfile(false);

    if (res.error) {
      Alert.alert('Update Failed', res.error);
    } else {
      setEditingInfo(false);
      Alert.alert('Saved', 'Your personal details have been updated.');
    }
  };

  const filteredOrders = useMemo(() => {
    const query = orderFilter.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter((order) =>
      order.receipt_number.toLowerCase().includes(query)
      || order.order_status.toLowerCase().includes(query)
      || order.payment_method.toLowerCase().includes(query)
    );
  }, [orders, orderFilter]);

  if (!user) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.guestWrap}>
          <View style={styles.guestBadge}>
            <Ionicons name="person-outline" size={44} color={Colors.primary} />
          </View>
          <Text style={styles.guestTitle}>Your SweetTreats Profile</Text>
          <Text style={styles.guestSub}>
            Sign in or create an account to manage your delivery info, view your
            order receipts, and check out faster.
          </Text>
          <TouchableOpacity
            onPress={() => setAuthVisible(true)}
            style={styles.signInBtn}
          >
            <Text style={styles.signInBtnText}>Log In / Create Account</Text>
          </TouchableOpacity>
        </View>

        <AuthPromptModal
          visible={authVisible}
          onClose={() => setAuthVisible(false)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={loadingOrders}
            onRefresh={loadOrders}
            tintColor={Colors.primary}
          />
        }
      >
        <View style={styles.headerRow}>
          <Text style={styles.heading}>Profile</Text>
          <TouchableOpacity onPress={signOut} style={styles.logoutBtn}>
            <Ionicons name="log-out-outline" size={18} color={Colors.danger} />
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        {/* Personal Info Card */}
        <View style={styles.card}>
          <View style={styles.profileTop}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(profile?.full_name || user.email || 'S')[0].toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>
                {profile?.full_name || 'SweetTreats Customer'}
              </Text>
              <Text style={styles.userEmail}>{user.email}</Text>
            </View>
            {isAdmin ? (
              <View style={styles.adminPill}>
                <Text style={styles.adminPillText}>Admin</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.divider} />

          <View style={styles.cardSubHeader}>
            <Text style={styles.sectionTitle}>Personal Information</Text>
            <TouchableOpacity onPress={() => setEditingInfo((v) => !v)}>
              <Text style={styles.editLink}>
                {editingInfo ? 'Cancel' : 'Edit Info'}
              </Text>
            </TouchableOpacity>
          </View>

          {editingInfo ? (
            <>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Full Name"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.label}>Phone Number</Text>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={setPhone}
                placeholder="Phone Number"
                placeholderTextColor={Colors.textMuted}
                keyboardType="phone-pad"
              />

              <Text style={styles.label}>Delivery Address</Text>
              <TextInput
                style={styles.input}
                value={deliveryAddress}
                onChangeText={setDeliveryAddress}
                placeholder="Delivery Address"
                placeholderTextColor={Colors.textMuted}
              />

              <TouchableOpacity
                onPress={handleSaveProfile}
                disabled={savingProfile}
                style={styles.saveBtn}
              >
                {savingProfile ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.saveBtnText}>Save Personal Info</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.infoGrid}>
              <View style={styles.infoRow}>
                <Ionicons name="call-outline" size={16} color={Colors.primary} />
                <Text style={styles.infoText}>
                  {profile?.phone || 'No phone number added yet'}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Ionicons name="location-outline" size={16} color={Colors.primary} />
                <Text style={styles.infoText}>
                  {profile?.delivery_address || 'No default delivery address yet'}
                </Text>
              </View>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Account Security</Text>
          <Text style={styles.label}>New Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Minimum 6 characters"
            placeholderTextColor={Colors.textMuted}
            secureTextEntry
          />
          {passwordMessage ? <Text style={styles.infoText}>{passwordMessage}</Text> : null}
          <TouchableOpacity onPress={handlePasswordChange} style={styles.saveBtn}>
            <Text style={styles.saveBtnText}>Update Password</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePasswordReset} style={{ marginTop: 10, alignItems: 'center' }}>
            <Text style={styles.editLink}>Send Password Reset Email</Text>
          </TouchableOpacity>
        </View>

        {notifications.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Order Updates</Text>
            {notifications.slice(0, 5).map((notification) => (
              <TouchableOpacity
                key={notification.id}
                onPress={async () => {
                  if (!notification.read_at) await markNotificationRead(notification.id);
                  setNotifications((current) => current.map((item) =>
                    item.id === notification.id
                      ? { ...item, read_at: new Date().toISOString() }
                      : item
                  ));
                }}
                style={styles.infoRow}
              >
                <Ionicons
                  name={notification.read_at ? 'notifications-outline' : 'notifications'}
                  size={16}
                  color={Colors.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoText}>{notification.title}</Text>
                  <Text style={styles.infoText}>{notification.message}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {/* Order Receipts Section */}
        <View style={styles.receiptsHeader}>
          <Text style={styles.receiptsHeading}>Order Receipts</Text>
          <Text style={styles.receiptsCount}>{filteredOrders.length} total</Text>
        </View>

        <TextInput
          style={styles.input}
          value={orderFilter}
          onChangeText={setOrderFilter}
          placeholder="Search receipts or order status..."
          placeholderTextColor={Colors.textMuted}
        />

        {loadingOrders && orders.length === 0 ? (
          <ActivityIndicator
            color={Colors.primary}
            style={{ marginTop: Spacing.lg }}
          />
        ) : orders.length === 0 ? (
          <View style={styles.emptyReceipts}>
            <Ionicons
              name="receipt-outline"
              size={38}
              color={Colors.primaryLight}
            />
            <Text style={styles.emptyReceiptsTitle}>No order receipts yet</Text>
            <Text style={styles.emptyReceiptsSub}>
              Once you place a cake or cupcake order, your receipt will appear here.
            </Text>
          </View>
        ) : (
          filteredOrders.map((order) => (
            <TouchableOpacity
              key={order.id}
              onPress={() => setSelectedReceipt(order)}
              style={styles.receiptCard}
            >
              <View style={styles.receiptTop}>
                <View>
                  <Text style={styles.receiptNum}>#{order.receipt_number}</Text>
                  <Text style={styles.receiptDate}>
                    {formatOrderDate(order.created_at)}
                  </Text>
                </View>
                <Text style={styles.receiptTotal}>
                  {formatCurrency(order.total_amount)}
                </Text>
              </View>

              <View style={styles.receiptBadges}>
                <View style={styles.statusPill}>
                  <Text style={styles.statusPillText}>
                    {order.order_status.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.methodPill}>
                  <Text style={styles.methodPillText}>{order.payment_method}</Text>
                </View>
                <Text style={styles.viewReceiptLink}>View Receipt ›</Text>
              </View>
              {order.order_status !== 'cancelled'
                && order.order_status !== 'baking'
                && order.order_status !== 'ready'
                && order.order_status !== 'delivered' ? (
                <TouchableOpacity
                  onPress={() => handleCancelOrder(order)}
                  style={{ marginTop: 10, alignSelf: 'flex-start' }}
                >
                  <Text style={{ color: Colors.danger, fontWeight: '800', fontSize: 12 }}>Cancel Order</Text>
                </TouchableOpacity>
              ) : null}
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      <ReceiptModal
        order={selectedReceipt}
        visible={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  guestWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  guestBadge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  guestTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.text,
  },
  guestSub: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    marginBottom: Spacing.lg,
  },
  signInBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 26,
    paddingVertical: 14,
    borderRadius: Radius.full,
  },
  signInBtnText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 15,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  heading: {
    fontSize: 26,
    fontWeight: '900',
    color: Colors.text,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.dangerBg,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  logoutText: {
    color: Colors.danger,
    fontWeight: '700',
    fontSize: 13,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: Colors.white,
    fontSize: 22,
    fontWeight: '900',
  },
  userName: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.text,
  },
  userEmail: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  adminPill: {
    backgroundColor: Colors.surfaceSoft,
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  adminPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.md,
  },
  cardSubHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.text,
  },
  editLink: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  infoGrid: {
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoText: {
    fontSize: 14,
    color: Colors.textSecondary,
    flex: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginTop: 8,
    marginBottom: 4,
  },
  input: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  saveBtnText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 14,
  },
  receiptsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  receiptsHeading: {
    fontSize: 19,
    fontWeight: '800',
    color: Colors.text,
  },
  receiptsCount: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  emptyReceipts: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyReceiptsTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 10,
  },
  emptyReceiptsSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  receiptCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: 10,
  },
  receiptTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  receiptNum: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  receiptDate: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  receiptTotal: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.primaryDark,
  },
  receiptBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    backgroundColor: Colors.surfaceSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  methodPill: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  methodPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  viewReceiptLink: {
    marginLeft: 'auto',
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
});
