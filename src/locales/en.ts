import type { FaceValidationTexts } from '../components/FaceDetectionScreen/SimpleFaceValidation';

const en: FaceValidationTexts = {
  turnLeft: 'Slowly turn your head to the left',
  turnRight: 'Slowly turn your head to the right',
  smile: 'Look at the camera and smile',
  captured: 'Great! Hold on...',
  timeoutError:
    'We could not detect the required action ({pose}). Please try again.',
  retry: 'Retry scanning',
  exit: 'Exit',
  close: 'Close',
  noCamera: 'No front camera found on this device',
  permissionRequired: 'Camera permission is required to verify your face',
  grantPermission: 'Grant permission',
  success: 'Face verification completed successfully',
};

export default en;
