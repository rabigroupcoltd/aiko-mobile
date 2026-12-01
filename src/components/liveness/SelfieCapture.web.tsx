import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { LIVENESS_COPY } from '@/data/copy';
import { colors, radius, screenGutter, spacing, typography } from '@/theme';
import { createLogger } from '@/utils/logger';
import { registerBlob, releaseBlob } from '@/utils/webBlobs';

const log = createLogger('selfie:web');

/** Longest side of the saved selfie. Matches the native upload size closely enough. */
const MAX_SIDE = 1080;

export interface SelfieCaptureProps {
  title?: string;
  /** Saves the confirmed photo. Throw with a user-facing message to keep the review up. */
  onConfirm: (uri: string) => Promise<void>;
  onBack: () => void;
  confirmLabel?: string;
  /** Customers may skip the photo. When set, a Skip button is offered before starting. */
  onSkip?: () => void;
}

type Phase = 'intro' | 'starting' | 'live' | 'review';

/**
 * Web version of the selfie step. Browsers cannot run the native blink/nod
 * liveness check, so on the web the rule is simpler: the photo must be taken
 * live with the front camera, right now. There is deliberately no file input
 * and no way to pick an existing picture.
 */
export function SelfieCapture({
  title = LIVENESS_COPY.screenTitle,
  onConfirm,
  onBack,
  confirmLabel = 'Use this photo',
  onSkip,
}: SelfieCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>('intro');
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => stopCamera, [stopCamera]);
  useEffect(() => () => {
    if (photo) releaseBlob(photo);
  }, [photo]);

  // Started from a tap: iPhone Safari is most reliable when the camera is.
  const startCamera = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        window.isSecureContext
          ? 'This browser cannot use the camera. Open Aiko in Safari or Chrome.'
          : 'The camera only works over a secure (https) connection.',
      );
      return;
    }

    setPhase('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      setPhase('live');
    } catch (err) {
      log.warn('camera failed to start', err);
      setPhase('intro');
      const name = (err as { name?: string })?.name;
      setError(
        name === 'NotAllowedError'
          ? 'Camera access is blocked. On iPhone: Settings › Safari › Camera › Allow, then try again.'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'No front camera was found on this device.'
            : 'Could not start the camera. Close other apps using it and try again.',
      );
    }
  }, []);

  // Attach the stream once the <video> is on screen.
  useEffect(() => {
    const video = videoRef.current;
    if (phase !== 'live' || !video || !streamRef.current) return;
    video.srcObject = streamRef.current;
    void video.play().catch((err) => log.warn('preview did not autoplay', err));
  }, [phase]);

  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setError('The camera is still starting. Try again in a moment.');
      return;
    }

    // Square crop from the centre, mirrored like the preview so the person
    // sees the same picture they framed.
    const side = Math.min(video.videoWidth, video.videoHeight);
    const out = Math.min(side, MAX_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Could not take the photo. Try again.');
      return;
    }
    ctx.translate(out, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(
      video,
      (video.videoWidth - side) / 2,
      (video.videoHeight - side) / 2,
      side,
      side,
      0,
      0,
      out,
      out,
    );

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Could not take the photo. Try again.');
          return;
        }
        stopCamera();
        setPhoto(registerBlob(blob));
        setPhase('review');
      },
      'image/jpeg',
      0.85,
    );
  }, [stopCamera]);

  const retake = useCallback(() => {
    if (photo) releaseBlob(photo);
    setPhoto(null);
    setError(null);
    void startCamera();
  }, [photo, startCamera]);

  const confirm = useCallback(async () => {
    if (!photo) return;
    setSaving(true);
    setError(null);
    try {
      await onConfirm(photo);
    } catch (err) {
      log.error('saving the selfie failed', err);
      setError(err instanceof Error && err.message ? err.message : 'Could not save the photo. Try again.');
      setSaving(false);
    }
  }, [photo, onConfirm]);

  return (
    <View style={styles.container}>
      {phase === 'live' || phase === 'starting' ? (
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: 'scaleX(-1)',
            backgroundColor: '#000',
          }}
        />
      ) : null}

      {phase === 'review' && photo ? (
        <View style={styles.reviewWrap}>
          <img src={photo} alt="Your selfie" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 24 }} />
        </View>
      ) : null}

      {phase === 'live' ? <View pointerEvents="none" style={styles.oval} /> : null}

      <SafeAreaView style={styles.chrome} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={styles.topBar}>
          <Pressable
            onPress={() => {
              stopCamera();
              onBack();
            }}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={styles.roundButton}>
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
          <Text style={styles.screenTitle}>{title}</Text>
          <View style={styles.roundButton} />
        </View>

        <View style={styles.bottom}>
          {phase === 'intro' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Take a selfie</Text>
              <Text style={styles.cardBody}>
                Your profile photo must be taken now with your front camera, so riders and customers know who
                they are meeting. Face the camera in good light, with nothing covering your face.
              </Text>
            </View>
          ) : null}
          {phase === 'live' ? (
            <Text style={styles.hint}>Fit your face inside the oval, then tap the button.</Text>
          ) : null}
          {phase === 'review' ? (
            <Text style={styles.hint}>Is your face clear and well lit?</Text>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {phase === 'intro' || phase === 'starting' ? (
            <Button label="Open camera" onPress={() => void startCamera()} loading={phase === 'starting'} />
          ) : null}

          {phase === 'intro' && onSkip ? (
            <>
              <Button label="Skip for now" variant="secondary" onPress={onSkip} />
              <Text style={styles.hint}>You can add a photo later from your profile.</Text>
            </>
          ) : null}

          {phase === 'live' ? (
            <View style={styles.shutterRow}>
              <Pressable
                onPress={capture}
                accessibilityRole="button"
                accessibilityLabel="Take photo"
                style={({ pressed }) => [styles.shutter, pressed && styles.shutterPressed]}>
                <View style={styles.shutterInner} />
              </Pressable>
            </View>
          ) : null}

          {phase === 'review' ? (
            <View style={styles.reviewButtons}>
              <Button label={confirmLabel} onPress={() => void confirm()} loading={saving} />
              <Button label="Retake" variant="secondary" onPress={retake} disabled={saving} />
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.neutral[900], overflow: 'hidden' },
  chrome: { flex: 1, justifyContent: 'space-between' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: screenGutter,
    paddingTop: spacing.sm,
  },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  backIcon: { fontSize: 28, lineHeight: 30, color: colors.onPrimary },
  screenTitle: { ...typography.subheading, color: colors.onPrimary },
  oval: {
    position: 'absolute',
    alignSelf: 'center',
    top: '18%',
    width: '68%',
    aspectRatio: 0.78,
    borderRadius: 9999,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  reviewWrap: {
    position: 'absolute',
    top: '14%',
    left: screenGutter,
    right: screenGutter,
    aspectRatio: 1,
  },
  bottom: { paddingHorizontal: screenGutter, paddingBottom: spacing.base, gap: spacing.md },
  card: {
    backgroundColor: 'rgba(17,25,23,0.82)',
    borderRadius: radius.lg,
    padding: spacing.base,
    gap: spacing.xxs,
  },
  cardTitle: { ...typography.heading, color: colors.onPrimary },
  cardBody: { ...typography.body, color: colors.onPrimary, opacity: 0.85 },
  hint: { ...typography.body, color: colors.onPrimary, textAlign: 'center' },
  error: {
    ...typography.bodySmall,
    color: colors.onPrimary,
    backgroundColor: colors.danger,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderRadius: 8,
    overflow: 'hidden',
  },
  shutterRow: { alignItems: 'center' },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: colors.onPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterPressed: { opacity: 0.7 },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.onPrimary },
  reviewButtons: { gap: spacing.sm },
});
