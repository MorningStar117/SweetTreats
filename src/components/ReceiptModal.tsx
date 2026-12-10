import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '../theme/colors';
import { Order } from '../types';
import { formatCurrency, formatOrderDate } from '../utils/format';

interface ReceiptModalProps {
  order: Order | null;
  visible: boolean;
  onClose: () => void;
}

export function ReceiptModal({ order, visible, onClose }: ReceiptModalProps) {
  if (!order) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.topRow}>
            <View style={styles.receiptIcon}>
              <Ionicons name="receipt-outline" size={22} color={Colors.primary} />
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.brand}>SweetTreats Bakery</Text>
            <Text style={styles.receiptNo}>Receipt #{order.receipt_number}</Text>
            <Text style={styles.date}>{formatOrderDate(order.created_at)}</Text>

            <View style={styles.statusRow}>
              <View style={styles.pill}>
                <Text style={styles.pillText}>
                  Order: {order.order_status.toUpperCase()}
                </Text>
              </View>
              <View style={styles.pill}>
                <Text style={styles.pillText}>{order.payment_method}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <Text style={styles.sectionHeading}>Customer & Delivery</Text>
            <Text style={styles.infoLine}>{order.customer_name}</Text>
            {order.customer_phone ? (
              <Text style={styles.infoSub}>{order.customer_phone}</Text>
            ) : null}
            {order.delivery_address ? (
              <Text style={styles.infoSub}>{order.delivery_address}</Text>
            ) : null}
            {order.payment_reference ? (
              <Text style={styles.infoSub}>
                Payment Ref: {order.payment_reference}
              </Text>
            ) : null}
            {order.notes ? (
              <Text style={styles.infoSub}>Note: {order.notes}</Text>
            ) : null}

            <View style={styles.divider} />

            <Text style={styles.sectionHeading}>Items Ordered</Text>
            {(order.order_items ?? []).map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>
                    {item.quantity}x {item.product_name}
                  </Text>
                  <Text style={styles.itemMeta}>
                    {item.product_category} • {formatCurrency(Number(item.unit_price))} each
                  </Text>
                </View>
                <Text style={styles.itemTotal}>
                  {formatCurrency(Number(item.line_total))}
                </Text>
              </View>
            ))}

            <View style={styles.divider} />

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Subtotal</Text>
              <Text style={styles.totalValue}>{formatCurrency(order.subtotal)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Delivery Fee</Text>
              <Text style={styles.totalValue}>
                {formatCurrency(order.delivery_fee)}
              </Text>
            </View>
            <View style={[styles.totalRow, { marginTop: 6 }]}>
              <Text style={styles.grandLabel}>Total</Text>
              <Text style={styles.grandValue}>
                {formatCurrency(order.total_amount)}
              </Text>
            </View>
          </ScrollView>

          <TouchableOpacity onPress={onClose} style={styles.doneBtn}>
            <Text style={styles.doneBtnText}>Close Receipt</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(59, 29, 42, 0.45)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 24,
    padding: Spacing.lg,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  receiptIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  receiptNo: {
    fontSize: 21,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 2,
  },
  date: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: Spacing.sm,
  },
  pill: {
    backgroundColor: Colors.surfaceSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.md,
  },
  sectionHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  infoLine: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  infoSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  itemMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  itemTotal: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  totalLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  totalValue: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  grandLabel: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.text,
  },
  grandValue: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  doneBtn: {
    marginTop: Spacing.md,
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
