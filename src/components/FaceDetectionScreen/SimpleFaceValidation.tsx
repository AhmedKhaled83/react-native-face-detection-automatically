import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  usePhotoOutput,
} from 'react-native-vision-camera';
import {
  createFaceDetectorOutput,
  type Face,
  type FaceDetectorOptions,
} from 'react-native-vision-camera-face-detector';

import ar from '../../locales/ar';
import en from '../../locales/en';
import compressImage from '../../utils/compressBase64Image';

// ---------------------------------------------------------------------------
// Optional sound support (react-native-sound-player is an optional peer dep)
// ---------------------------------------------------------------------------
let SoundPlayer: any = null;
try {
  const mod = require('react-native-sound-player');
  SoundPlayer = mod?.default ?? mod;
} catch {
  SoundPlayer = null;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type FacePose = 'Turned Left' | 'Turned Right' | 'Smile';

export type FaceValidationLanguage = 'en' | 'ar';

export interface CapturedFace {
  /** The pose the user performed for this image. */
  pose: FacePose;
  /** Local file uri of the captured (compressed) image. */
  uri: string;
}

export interface FaceValidationResult {
  success: true;
  /** Captured images, in the order they were taken. */
  images: CapturedFace[];
}

export interface FaceValidationTexts {
  turnLeft: string;
  turnRight: string;
  smile: string;
  captured: string;
  /** `{pose}` is replaced with the pose instruction. */
  timeoutError: string;
  retry: string;
  exit: string;
  /** Accessibility label of the X button on the camera screen. */
  close: string;
  noCamera: string;
  permissionRequired: string;
  grantPermission: string;
  success: string;
}

export interface SimpleFaceValidationProps {
  /** Called once all poses were captured successfully. */
  onComplete?: (result: FaceValidationResult) => void;
  /** Called when the user presses the exit button. */
  onCancel?: () => void;
  /** Called when a step times out. */
  onError?: (message: string) => void;
  /** UI + voice language. Default: `en`. */
  language?: FaceValidationLanguage;
  /** Override any of the UI texts. */
  texts?: Partial<FaceValidationTexts>;
  /** Fixed order of poses. Default: a random order of the 3 poses. */
  poses?: FacePose[];
  /** Time (ms) allowed for each pose before showing an error. Default: 10000. */
  stepTimeout?: number;
  /** Play voice instructions (requires react-native-sound-player). Default: true. */
  enableSound?: boolean;
  /** Main color for buttons and the face frame. Default: `#397374`. */
  primaryColor?: string;
  /** Show an X button on the camera screen that calls `onCancel`. Default: true. */
  showCloseButton?: boolean;
  style?: StyleProp<ViewStyle>;
}

type Status = 'scanning' | 'captured' | 'error' | 'done';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const ALL_POSES: FacePose[] = ['Turned Left', 'Turned Right', 'Smile'];

const POSE_FLOWS: FacePose[][] = [
  ['Turned Left', 'Turned Right', 'Smile'],
  ['Turned Right', 'Turned Left', 'Smile'],
  ['Smile', 'Turned Right', 'Turned Left'],
  ['Smile', 'Turned Left', 'Turned Right'],
];

const YAW_THRESHOLD = 10;
const SMILE_THRESHOLD = 0.3;
/** Time (ms) the "captured" feedback stays on screen before the next step. */
const CAPTURE_DELAY = 800;
/**
 * Short pause (ms) after a step starts before detection begins, so the user
 * hears the start of the instruction. It does not wait for the whole voice
 * clip, so English (~1.8s) and Arabic (~3.1s) clips respond equally fast.
 */
const INSTRUCTION_GRACE = 500;
/** Minimum time (ms) between two face results handled on the JS side. */
const DETECTION_INTERVAL = 100;

const FACE_DETECTION_OPTIONS: FaceDetectorOptions = {
  performanceMode: 'fast',
  runLandmarks: false,
  runContours: false,
  runClassifications: true,
  trackingEnabled: false,
  cameraFacing: 'front',
};

const DEFAULT_TEXTS: Record<FaceValidationLanguage, FaceValidationTexts> = {
  en,
  ar,
};

const POSE_ICONS: Record<FacePose, number> = {
  'Turned Left': require('../../assets/FacesDetection/Turned Left.png'),
  'Turned Right': require('../../assets/FacesDetection/Turned Right.png'),
  'Smile': require('../../assets/FacesDetection/Smile.png'),
};

const SUCCESS_ICON = require('../../assets/FacesDetection/success_vector.png');
const ERROR_ICON = require('../../assets/FacesDetection/error_vector.png');
const SUCCESS_SOUND = require('../../assets/FacesDetection/sounds/success.mp3');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const pickRandomFlow = (): FacePose[] => {
  const index = Math.floor(Math.random() * POSE_FLOWS.length);
  return [...(POSE_FLOWS[index] ?? ALL_POSES)];
};

const buildFlow = (poses?: FacePose[]): FacePose[] => {
  const valid = (poses ?? []).filter((p) => ALL_POSES.includes(p));
  return valid.length > 0 ? [...valid] : pickRandomFlow();
};

const isPoseMatched = (face: Face, pose: FacePose): boolean => {
  const yaw = face.yawAngle * -1;
  switch (pose) {
    case 'Smile':
      return (face.smilingProbability ?? 0) > SMILE_THRESHOLD;
    case 'Turned Right':
      return yaw > YAW_THRESHOLD;
    case 'Turned Left':
      return yaw < -YAW_THRESHOLD;
    default:
      return false;
  }
};

const getPoseText = (texts: FaceValidationTexts, pose?: FacePose): string => {
  switch (pose) {
    case 'Turned Left':
      return texts.turnLeft;
    case 'Turned Right':
      return texts.turnRight;
    case 'Smile':
      return texts.smile;
    default:
      return '';
  }
};

const getInstructionSound = (
  language: FaceValidationLanguage,
  pose: FacePose
): number => {
  if (language === 'ar') {
    switch (pose) {
      case 'Smile':
        return require('../../assets/FacesDetection/sounds/ar/smile.mp3');
      case 'Turned Right':
        return require('../../assets/FacesDetection/sounds/ar/right.mp3');
      case 'Turned Left':
        return require('../../assets/FacesDetection/sounds/ar/left.mp3');
    }
  }
  switch (pose) {
    case 'Smile':
      return require('../../assets/FacesDetection/sounds/en/smile.mp3');
    case 'Turned Right':
      return require('../../assets/FacesDetection/sounds/en/right.mp3');
    case 'Turned Left':
    default:
      return require('../../assets/FacesDetection/sounds/en/left.mp3');
  }
};

const playAsset = (asset: number) => {
  if (!SoundPlayer?.playAsset) return false;
  try {
    SoundPlayer.playAsset(asset);
    return true;
  } catch (e) {
    console.warn('[FaceDetection] Sound error:', e);
    return false;
  }
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function SimpleFaceValidation({
  onComplete,
  onCancel,
  onError,
  language = 'en',
  texts: customTexts,
  poses,
  stepTimeout = 10000,
  enableSound = true,
  primaryColor = '#397374',
  showCloseButton = true,
  style,
}: SimpleFaceValidationProps) {
  const texts = useMemo<FaceValidationTexts>(
    () => ({ ...DEFAULT_TEXTS[language], ...customTexts }),
    [language, customTexts]
  );

  const device = useCameraDevice('front');
  const { hasPermission, requestPermission } = useCameraPermission();
  const photoOutput = usePhotoOutput({ qualityPrioritization: 'speed' });

  const [flow, setFlow] = useState<FacePose[]>(() => buildFlow(poses));
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<Status>('scanning');
  const [attempt, setAttempt] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  // Refs are read from the face detector callback (runs outside React render).
  const flowRef = useRef(flow);
  const stepRef = useRef(0);
  const statusRef = useRef<Status>('scanning');
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const imagesRef = useRef<CapturedFace[]>([]);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDetectionRef = useRef(0);
  const latestPropsRef = useRef({ onComplete, enableSound });
  const photoOutputRef = useRef(photoOutput);

  useEffect(() => {
    latestPropsRef.current = { onComplete, enableSound };
  }, [onComplete, enableSound]);

  useEffect(() => {
    photoOutputRef.current = photoOutput;
  }, [photoOutput]);

  // Ask for camera permission on mount.
  useEffect(() => {
    if (!hasPermission) {
      requestPermission();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clear pending timers on unmount.
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      statusRef.current = 'done';
    };
  }, []);

  const currentPose = flow[step];

  // Step timeout: show an error if the pose is not detected in time.
  useEffect(() => {
    if (status !== 'scanning') return;
    const timer = setTimeout(() => {
      if (statusRef.current !== 'scanning') return;
      const message = texts.timeoutError.replace(
        '{pose}',
        getPoseText(texts, flowRef.current[stepRef.current])
      );
      statusRef.current = 'error';
      imagesRef.current = [];
      setStatus('error');
      setErrorMsg(message);
      onError?.(message);
    }, stepTimeout);
    return () => clearTimeout(timer);
  }, [status, step, attempt, stepTimeout, texts, onError]);

  // Voice instruction for the current step. Detection pauses only for a short
  // grace period, not for the whole clip, so it stays responsive in every
  // language.
  useEffect(() => {
    if (!hasPermission || !enableSound || !SoundPlayer || status !== 'scanning')
      return;
    const pose = flow[step];
    if (!pose) return;

    if (!playAsset(getInstructionSound(language, pose))) return;

    speakingRef.current = true;
    const grace = setTimeout(() => {
      speakingRef.current = false;
    }, INSTRUCTION_GRACE);

    return () => {
      clearTimeout(grace);
      speakingRef.current = false;
    };
  }, [hasPermission, enableSound, status, step, attempt, flow, language]);

  // Native face detector output. It runs ML Kit on its own native thread and
  // calls `onFacesDetected` on the JS thread, so no worklets are needed.
  // Created once: the handler reads everything it needs from refs.
  const faceDetectorOutput = useMemo(
    () =>
      createFaceDetectorOutput({
        ...FACE_DETECTION_OPTIONS,
        onFacesDetected: async (faces: Face[]) => {
          if (
            statusRef.current !== 'scanning' ||
            busyRef.current ||
            speakingRef.current
          ) {
            return;
          }

          const now = Date.now();
          if (now - lastDetectionRef.current < DETECTION_INTERVAL) return;
          lastDetectionRef.current = now;

          const face = faces?.[0];
          const currentStep = stepRef.current;
          const pose = flowRef.current[currentStep];
          if (!face || !pose || !isPoseMatched(face, pose)) return;

          const isStillOnStep = () =>
            statusRef.current === 'captured' && stepRef.current === currentStep;

          // Show feedback right away; the photo is taken while it is visible.
          busyRef.current = true;
          statusRef.current = 'captured';
          setStatus('captured');
          if (latestPropsRef.current.enableSound) {
            playAsset(SUCCESS_SOUND);
          }

          const backToScanning = () => {
            if (!isStillOnStep()) return;
            statusRef.current = 'scanning';
            setStatus('scanning');
          };

          try {
            const photo = await photoOutputRef.current.capturePhotoToFile(
              { enableShutterSound: false },
              {}
            );
            if (!photo?.filePath) {
              backToScanning();
              return;
            }
            if (!isStillOnStep()) return;

            const uri = await compressImage(photo.filePath);
            if (!isStillOnStep()) return;

            imagesRef.current = [...imagesRef.current, { pose, uri }];

            advanceTimerRef.current = setTimeout(() => {
              if (statusRef.current !== 'captured') return;
              const next = currentStep + 1;
              if (next >= flowRef.current.length) {
                statusRef.current = 'done';
                setStatus('done');
                latestPropsRef.current.onComplete?.({
                  success: true,
                  images: imagesRef.current,
                });
              } else {
                stepRef.current = next;
                statusRef.current = 'scanning';
                setStep(next);
                setStatus('scanning');
              }
            }, CAPTURE_DELAY);
          } catch (e) {
            console.warn('[FaceDetection] Capture error:', e);
            backToScanning();
          } finally {
            busyRef.current = false;
          }
        },
        onError: (error: Error) => {
          console.warn('[FaceDetection] Detection error:', error);
        },
      }),
    []
  );

  const cameraOutputs = useMemo(
    () => [faceDetectorOutput, photoOutput],
    [faceDetectorOutput, photoOutput]
  );

  const handleRetry = () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    const newFlow = buildFlow(poses);
    flowRef.current = newFlow;
    stepRef.current = 0;
    statusRef.current = 'scanning';
    imagesRef.current = [];
    busyRef.current = false;
    setFlow(newFlow);
    setStep(0);
    setErrorMsg('');
    setStatus('scanning');
    setAttempt((a) => a + 1);
  };

  const handleGrantPermission = async () => {
    const granted = await requestPermission();
    if (!granted) {
      Linking.openSettings();
    }
  };

  const primaryButton = [styles.button, { backgroundColor: primaryColor }];
  const secondaryButton = [
    styles.button,
    styles.secondaryButton,
    { borderColor: primaryColor },
  ];

  // ----- Permission -----
  if (!hasPermission) {
    return (
      <View style={[styles.messageContainer, style]}>
        <Text style={styles.message}>{texts.permissionRequired}</Text>
        <TouchableOpacity style={primaryButton} onPress={handleGrantPermission}>
          <Text style={styles.buttonText}>{texts.grantPermission}</Text>
        </TouchableOpacity>
        {onCancel ? (
          <TouchableOpacity style={secondaryButton} onPress={onCancel}>
            <Text style={[styles.secondaryButtonText, { color: primaryColor }]}>
              {texts.exit}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  // ----- No camera -----
  if (!device) {
    return (
      <View style={[styles.messageContainer, style]}>
        <Text style={styles.message}>{texts.noCamera}</Text>
        {onCancel ? (
          <TouchableOpacity style={primaryButton} onPress={onCancel}>
            <Text style={styles.buttonText}>{texts.exit}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  // ----- Error -----
  if (status === 'error') {
    return (
      <View style={[styles.messageContainer, style]}>
        <Image source={ERROR_ICON} style={styles.resultIcon} />
        <Text style={styles.message}>{errorMsg}</Text>
        <TouchableOpacity style={primaryButton} onPress={handleRetry}>
          <Text style={styles.buttonText}>{texts.retry}</Text>
        </TouchableOpacity>
        {onCancel ? (
          <TouchableOpacity style={secondaryButton} onPress={onCancel}>
            <Text style={[styles.secondaryButtonText, { color: primaryColor }]}>
              {texts.exit}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  // ----- Done -----
  if (status === 'done') {
    return (
      <View style={[styles.messageContainer, style]}>
        <Image source={SUCCESS_ICON} style={styles.resultIcon} />
        <Text style={styles.message}>{texts.success}</Text>
      </View>
    );
  }

  // ----- Camera -----
  const isCaptured = status === 'captured';

  return (
    <View style={[styles.container, style]}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={true}
        outputs={cameraOutputs}
      />

      <View style={styles.overlay} pointerEvents="box-none">
        <View style={styles.progress}>
          {flow.map((pose, index) => (
            <View
              key={`${pose}-${index}`}
              style={[
                styles.progressDot,
                index < step || (index === step && isCaptured)
                  ? { backgroundColor: primaryColor }
                  : null,
              ]}
            />
          ))}
        </View>

        <View
          style={[
            styles.faceFrame,
            isCaptured ? styles.faceFrameCaptured : null,
          ]}
        />

        <View style={styles.instructionCard}>
          {isCaptured ? (
            <Image source={SUCCESS_ICON} style={styles.instructionIcon} />
          ) : currentPose ? (
            <Image
              source={POSE_ICONS[currentPose]}
              style={styles.instructionIcon}
            />
          ) : (
            <ActivityIndicator color="#fff" />
          )}
          <Text style={styles.instructionText}>
            {isCaptured ? texts.captured : getPoseText(texts, currentPose)}
          </Text>
        </View>
      </View>

      {showCloseButton && onCancel ? (
        <TouchableOpacity
          style={[
            styles.closeButton,
            language === 'ar' ? styles.closeButtonStart : styles.closeButtonEnd,
          ]}
          onPress={onCancel}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={texts.close}
        >
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: '#000',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingBottom: 40,
  },
  progress: {
    flexDirection: 'row',
    gap: 8,
  },
  closeButton: {
    position: 'absolute',
    top: 48,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#131722CC',
  },
  closeButtonStart: {
    left: 16,
  },
  closeButtonEnd: {
    right: 16,
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 20,
    lineHeight: 22,
    fontWeight: 'bold',
  },
  progressDot: {
    width: 32,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ffffff66',
  },
  faceFrame: {
    width: 250,
    height: 330,
    borderRadius: 165,
    borderWidth: 4,
    borderStyle: 'dashed',
    borderColor: '#ffffff',
  },
  faceFrameCaptured: {
    borderColor: '#2ecc71',
    borderStyle: 'solid',
  },
  instructionCard: {
    width: '85%',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: '#131722CC',
  },
  instructionIcon: {
    width: 64,
    height: 64,
    resizeMode: 'contain',
    marginBottom: 10,
  },
  instructionText: {
    color: '#fff',
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'center',
  },
  messageContainer: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#FEFEFE',
  },
  resultIcon: {
    width: 120,
    height: 120,
    resizeMode: 'contain',
    marginBottom: 24,
  },
  message: {
    textAlign: 'center',
    fontSize: 18,
    color: '#4E5A78',
    lineHeight: 26,
    marginBottom: 32,
  },
  button: {
    width: '90%',
    alignItems: 'center',
    paddingVertical: 15,
    borderRadius: 16,
    marginVertical: 6,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  secondaryButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
});
