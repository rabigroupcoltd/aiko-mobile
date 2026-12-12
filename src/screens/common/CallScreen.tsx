import { useEffect, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PulseDot } from '@/components/motion';
import { Avatar, Icon, type IconName } from '@/components/ui';
import { answer, decline, hangUp, toggleMute, toggleSpeaker } from '@/services/calls/callController';
import { isCallLive, useCallStore, type CallPhase } from '@/store/callStore';
import { green, makeStyles, useTheme } from '@/theme';

const STATUS: Record<CallPhase, string> = {
  idle: '',
  outgoing: 'Ringing…',
  incoming: 'Incoming Aiko call',
  connecting: 'Connecting…',
  active: '',
  ended: 'Call ended',
};

function roleLabel(role?: string) {
  if (role === 'RIDER') return 'Your rider';
  if (role === 'CUSTOMER') return 'Your customer';
  return 'Aiko call';
}

function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function CallScreen() {
  const styles = useStyles();
  const { colors } = useTheme();

  const phase = useCallStore((s) => s.phase);
  const peer = useCallStore((s) => s.peer);
  const call = useCallStore((s) => s.call);
  const muted = useCallStore((s) => s.muted);
  const speaker = useCallStore((s) => s.speaker);
  const connectedAt = useCallStore((s) => s.connectedAt);
  const endedMessage = useCallStore((s) => s.endedMessage);

  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (phase !== 'active') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  // Back would leave a live call with no way back to its controls.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () =>
      isCallLive(useCallStore.getState().phase),
    );
    return () => sub.remove();
  }, []);

  const status =
    phase === 'active'
      ? formatDuration(now - (connectedAt ?? now))
      : phase === 'ended'
        ? (endedMessage ?? STATUS.ended)
        : STATUS[phase];

  const order = call?.orderCode ? ` · order ${call.orderCode}` : '';

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Text style={styles.brand}>Aiko call{order}</Text>
      </View>

      <Animated.View entering={FadeIn.duration(300)} style={styles.center}>
        <View style={styles.avatarRing}>
          <Avatar uri={peer?.photoUrl} name={peer?.name ?? undefined} size={112} />
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {peer?.name || 'Your contact'}
        </Text>
        <Text style={styles.role}>{roleLabel(peer?.role)}</Text>

        <View style={styles.statusRow}>
          {phase === 'outgoing' || phase === 'incoming' || phase === 'connecting' ? (
            <PulseDot color={green[300]} />
          ) : null}
          <Text style={[styles.status, phase === 'ended' && { color: colors.danger }]}>{status}</Text>
        </View>
      </Animated.View>

      {phase === 'incoming' ? (
        <View style={styles.answerRow}>
          <RoundButton
            icon="phone-off"
            label="Decline"
            tone="danger"
            onPress={() => void decline()}
          />
          <RoundButton icon="phone" label="Answer" tone="accept" onPress={() => void answer()} />
        </View>
      ) : phase === 'ended' ? (
        <View style={styles.answerRow} />
      ) : (
        <View>
          <View style={styles.controlRow}>
            <RoundButton
              icon={muted ? 'mic-off' : 'mic'}
              label={muted ? 'Unmute' : 'Mute'}
              tone={muted ? 'on' : 'plain'}
              onPress={() => void toggleMute()}
            />
            {/* A web page cannot switch between earpiece and speaker. */}
            {Platform.OS !== 'web' ? (
              <RoundButton
                icon="volume"
                label="Speaker"
                tone={speaker ? 'on' : 'plain'}
                onPress={() => void toggleSpeaker()}
              />
            ) : null}
          </View>
          <View style={styles.hangUpRow}>
            <RoundButton
              icon="phone-off"
              label={phase === 'outgoing' ? 'Cancel' : 'End'}
              tone="danger"
              onPress={() => void hangUp()}
            />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

type Tone = 'plain' | 'on' | 'danger' | 'accept';

function RoundButton({
  icon,
  label,
  tone,
  onPress,
}: {
  icon: IconName;
  label: string;
  tone: Tone;
  onPress: () => void;
}) {
  const styles = useStyles();

  const background =
    tone === 'danger' ? '#E5484D' : tone === 'accept' ? green[500] : tone === 'on' ? '#FFFFFF' : 'rgba(255,255,255,0.16)';
  const iconColor = tone === 'on' ? '#0B3D24' : '#FFFFFF';

  return (
    <View style={styles.buttonWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: background, opacity: pressed ? 0.8 : 1 },
        ]}>
        <Icon name={icon} size={28} color={iconColor} strokeWidth={2.2} />
      </Pressable>
      <Text style={styles.buttonLabel}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ type }) => ({
  root: { flex: 1, backgroundColor: '#0B3D24', justifyContent: 'space-between' },
  top: { alignItems: 'center', paddingTop: 16 },
  brand: { ...type.caption, color: 'rgba(255,255,255,0.7)', letterSpacing: 0.4 },
  center: { alignItems: 'center', paddingHorizontal: 24 },
  avatarRing: {
    padding: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth * 3,
    borderColor: 'rgba(255,255,255,0.25)',
    marginBottom: 20,
  },
  name: { ...type.title, color: '#FFFFFF', textAlign: 'center' },
  role: { ...type.body, color: 'rgba(255,255,255,0.75)', marginTop: 4 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, minHeight: 24 },
  status: { ...type.label, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  answerRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 32,
    paddingBottom: 48,
    minHeight: 140,
  },
  controlRow: { flexDirection: 'row', justifyContent: 'space-evenly', paddingHorizontal: 32 },
  hangUpRow: { alignItems: 'center', paddingTop: 28, paddingBottom: 48 },
  buttonWrap: { alignItems: 'center', gap: 8 },
  button: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { ...type.caption, color: '#FFFFFF' },
}));
