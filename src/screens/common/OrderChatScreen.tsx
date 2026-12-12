import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Icon, Screen } from '@/components/ui';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { useRideEvent } from '@/hooks/useRideSocket';
import {
  MarkMessagesReadManager,
  SendOrderMessageManager,
  useGetOrderMessagesManager,
} from '@/modules/orders/ordersController';
import type { RideMessage } from '@/modules/orders/ordersTypes';
import { useAuthStore } from '@/store/authStore';
import { makeStyles, radius, spacing, useTheme } from '@/theme';

import { QUICK_REPLIES, type ChatSide } from './chatQuickReplies';

interface Props {
  navigation: { goBack: () => void };
  route: { params: { orderId: string; title?: string; side?: ChatSide } };
}

/** A message we have shown but the server has not confirmed yet. */
interface PendingMessage {
  key: string;
  content: string;
  createdAt: string;
  failed: boolean;
}

type Row =
  | { kind: 'day'; key: string; label: string }
  | {
      kind: 'message';
      key: string;
      content: string;
      createdAt: string;
      mine: boolean;
      /** Same sender as the message before it: drawn closer together. */
      continued: boolean;
      state: 'sending' | 'failed' | 'sent' | 'read' | null;
      pendingKey?: string;
    };

export function OrderChatScreen({ navigation, route }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { orderId, title, side = 'customer' } = route.params;

  const myUserId = useAuthStore((s) => s.user?.id);
  const keyboard = useKeyboardInset(insets.bottom);

  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const listRef = useRef<FlatList<Row>>(null);

  const { data: messages, refetch } = useGetOrderMessagesManager({
    id: orderId,
    refetchInterval: 20_000,
  });

  const { sendMessage } = SendOrderMessageManager();
  const { markRead } = MarkMessagesReadManager();

  const markReadRef = useRef(markRead);
  markReadRef.current = markRead;

  useEffect(() => {
    if (!orderId) return;
    void markReadRef.current(orderId).catch(() => undefined);
  }, [orderId]);

  useRideEvent(
    'MESSAGE',
    ({ message }) => {
      if (message?.orderId !== orderId) return;
      void refetch();
      void markReadRef.current(orderId).catch(() => undefined);
    },
    Boolean(orderId),
  );

  useRideEvent(
    'MESSAGE_READ',
    (payload) => {
      if (payload?.orderId !== orderId) return;
      if (payload.readerId === myUserId) return; // our own receipt
      void refetch();
    },
    Boolean(orderId),
  );

  const rows = useMemo(
    () => buildRows(messages ?? [], pending, myUserId),
    [messages, pending, myUserId],
  );

  const scrollToEnd = useCallback((animated = true) => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated }));
  }, []);

  // Keep the newest message in view when the keyboard opens.
  useEffect(() => {
    if (keyboard > 0) scrollToEnd();
  }, [keyboard, scrollToEnd]);

  const send = useCallback(
    async (text: string, retryKey?: string) => {
      const content = text.trim();
      if (!content || !orderId) return;

      const key = retryKey ?? `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setPending((list) =>
        retryKey
          ? list.map((p) => (p.key === key ? { ...p, failed: false } : p))
          : [...list, { key, content, createdAt: new Date().toISOString(), failed: false }],
      );
      scrollToEnd();

      try {
        await sendMessage({ id: orderId, content });
        await refetch();
        setPending((list) => list.filter((p) => p.key !== key));
      } catch {
        setPending((list) => list.map((p) => (p.key === key ? { ...p, failed: true } : p)));
      }
    },
    [orderId, sendMessage, refetch, scrollToEnd],
  );

  const handleSend = () => {
    if (!draft.trim()) return;
    void send(draft);
    setDraft('');
  };

  const retry = (key: string) => {
    const message = pending.find((p) => p.key === key);
    if (message) void send(message.content, key);
  };

  const otherParty = side === 'rider' ? 'customer' : 'rider';
  const name = title ?? (side === 'rider' ? 'Customer' : 'Your rider');
  const canSend = draft.trim().length > 0;

  return (
    <Screen padded={false} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={navigation.goBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.back}>
          <Icon name="chevron-left" size={26} />
        </Pressable>
        <Avatar name={name} size={38} />
        <View style={styles.headerText}>
          <Text style={styles.title} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {side === 'rider' ? 'Customer' : 'Your rider'} · Order chat
          </Text>
        </View>
      </View>

      <FlatList
        ref={listRef}
        style={styles.flex}
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        onContentSizeChange={() => scrollToEnd(false)}
        renderItem={({ item }) =>
          item.kind === 'day' ? (
            <Text style={styles.day}>{item.label}</Text>
          ) : (
            <Bubble row={item} onRetry={retry} />
          )
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Icon name="message" size={26} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>No messages yet</Text>
            <Text style={styles.emptyText}>
              Messages here go straight to your {otherParty}. Tap a quick reply below or
              type your own.
            </Text>
          </View>
        }
      />

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, keyboard) + spacing.sm },
        ]}>
        {canSend ? null : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={styles.quickRow}>
            {QUICK_REPLIES[side].map((text) => (
              <Pressable
                key={text}
                onPress={() => void send(text)}
                accessibilityRole="button"
                accessibilityLabel={`Send: ${text}`}
                style={({ pressed }) => [styles.quick, pressed && styles.pressed]}>
                <Text style={styles.quickText}>{text}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Type a message"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            multiline
            // A browser draws a multiline field two rows tall unless told otherwise.
            {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : null)}
            maxLength={2000}
            accessibilityLabel="Message"
            onFocus={() => scrollToEnd()}
            // Enter sends on a computer keyboard; Shift+Enter adds a line.
            onKeyPress={
              Platform.OS === 'web'
                ? (e: any) => {
                    if (e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) {
                      e.preventDefault?.();
                      handleSend();
                    }
                  }
                : undefined
            }
          />
          <Pressable
            onPress={handleSend}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={({ pressed }) => [
              styles.send,
              !canSend && styles.sendDisabled,
              pressed && styles.pressed,
            ]}>
            <Icon name="send" size={20} color={colors.onPrimary} />
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

function Bubble({
  row,
  onRetry,
}: {
  row: Extract<Row, { kind: 'message' }>;
  onRetry: (key: string) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { mine, state } = row;
  const metaColor = mine ? colors.onPrimary : colors.textMuted;

  const body = (
    <View
      style={[
        styles.bubble,
        mine ? styles.bubbleMine : styles.bubbleTheirs,
        row.continued && (mine ? styles.bubbleMineContinued : styles.bubbleTheirsContinued),
        state === 'failed' && styles.bubbleFailed,
      ]}>
      <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{row.content}</Text>
      <View style={styles.meta}>
        <Text style={[styles.time, { color: metaColor }]}>{timeOf(row.createdAt)}</Text>
        {mine && state === 'sending' ? <Icon name="clock" size={11} color={metaColor} /> : null}
        {mine && (state === 'sent' || state === 'read') ? <Ticks read={state === 'read'} /> : null}
      </View>
    </View>
  );

  return (
    <View
      style={[
        styles.row,
        mine && styles.rowMine,
        row.continued ? styles.rowContinued : styles.rowNewSender,
      ]}>
      {state === 'failed' && row.pendingKey ? (
        <Pressable
          onPress={() => onRetry(row.pendingKey!)}
          accessibilityRole="button"
          accessibilityLabel="Message not sent. Tap to retry."
          style={styles.failedWrap}>
          {body}
          <Text style={styles.failedText}>Not sent · Tap to retry</Text>
        </Pressable>
      ) : (
        body
      )}
    </View>
  );
}

/** One tick when delivered to the server, two when the other side has read it. */
function Ticks({ read }: { read: boolean }) {
  const { colors } = useTheme();
  const color = read ? '#9BE7FF' : colors.onPrimary;
  return (
    <View style={{ flexDirection: 'row', width: read ? 18 : 12 }} accessibilityLabel={read ? 'Read' : 'Sent'}>
      <Icon name="check" size={13} color={color} strokeWidth={2.5} />
      {read ? (
        <View style={{ position: 'absolute', left: 5 }}>
          <Icon name="check" size={13} color={color} strokeWidth={2.5} />
        </View>
      ) : null}
    </View>
  );
}

function buildRows(
  messages: RideMessage[],
  pending: PendingMessage[],
  myUserId?: string,
): Row[] {
  const all = [
    ...messages.map((m) => ({
      key: m.id,
      content: m.content,
      createdAt: m.createdAt,
      senderId: m.senderId,
      state:
        m.senderId === myUserId ? (m.readAt ? ('read' as const) : ('sent' as const)) : null,
      pendingKey: undefined as string | undefined,
    })),
    ...pending.map((p) => ({
      key: p.key,
      content: p.content,
      createdAt: p.createdAt,
      senderId: myUserId ?? 'me',
      state: p.failed ? ('failed' as const) : ('sending' as const),
      pendingKey: p.key,
    })),
  ];

  const rows: Row[] = [];
  let lastDay = '';
  let lastSender = '';
  for (const m of all) {
    const day = new Date(m.createdAt).toDateString();
    if (day !== lastDay) {
      rows.push({ kind: 'day', key: `day-${day}`, label: dayLabel(m.createdAt) });
      lastDay = day;
      lastSender = '';
    }
    rows.push({
      kind: 'message',
      key: m.key,
      content: m.content,
      createdAt: m.createdAt,
      mine: m.senderId === myUserId,
      continued: m.senderId === lastSender,
      state: m.state,
      pendingKey: m.pendingKey,
    });
    lastSender = m.senderId;
  }
  return rows;
}

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

const useStyles = makeStyles(({ colors, type }) => ({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
    backgroundColor: colors.background,
  },
  back: { marginLeft: -spacing.xs },
  headerText: { flex: 1 },
  title: { ...type.subheading },
  subtitle: { ...type.caption, color: colors.textMuted },

  list: { paddingHorizontal: spacing.base, paddingVertical: spacing.md, flexGrow: 1 },
  day: {
    ...type.caption,
    alignSelf: 'center',
    color: colors.textSecondary,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs + 1,
    borderRadius: radius.pill,
    marginVertical: spacing.md,
    overflow: 'hidden',
  },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: { ...type.subheading },
  emptyText: { ...type.bodySmall, color: colors.textMuted, textAlign: 'center', maxWidth: 280 },

  row: { flexDirection: 'row' },
  rowMine: { justifyContent: 'flex-end' },
  rowNewSender: { marginTop: spacing.sm },
  rowContinued: { marginTop: spacing.xxs },

  bubble: {
    maxWidth: '80%',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs + 2,
    borderRadius: radius.lg,
  },
  bubbleTheirs: { backgroundColor: colors.surfaceAlt, borderBottomLeftRadius: 4 },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleTheirsContinued: { borderTopLeftRadius: 4 },
  bubbleMineContinued: { borderTopRightRadius: 4 },
  bubbleFailed: { opacity: 0.6 },
  bubbleText: { ...type.body, fontSize: 15, lineHeight: 21 },
  bubbleTextMine: { color: colors.onPrimary },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 3,
    marginTop: 2,
  },
  time: { fontSize: 11, opacity: 0.85 },
  failedWrap: { alignItems: 'flex-end', maxWidth: '100%' },
  failedText: { ...type.caption, color: colors.danger, marginTop: 2 },

  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.background,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  quickRow: { paddingHorizontal: spacing.base, gap: spacing.sm },
  quick: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySubtle,
  },
  quickText: { ...type.label, color: colors.primaryDarker },

  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.base,
  },
  input: {
    flex: 1,
    ...type.body,
    // 16px or more stops iPhone Safari zooming in on focus.
    fontSize: 16,
    minHeight: 46,
    maxHeight: 120,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 23,
    paddingHorizontal: spacing.base,
    paddingTop: 12,
    paddingBottom: 12,
    color: colors.text,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
}));
