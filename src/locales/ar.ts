import type { FaceValidationTexts } from '../components/FaceDetectionScreen/SimpleFaceValidation';

const ar: FaceValidationTexts = {
  turnLeft: 'أدر رأسك ببطء إلى اليسار',
  turnRight: 'أدر رأسك ببطء إلى اليمين',
  smile: 'انظر إلى الكاميرا وابتسم',
  captured: 'ممتاز! انتظر قليلاً...',
  timeoutError:
    'لم نتمكن من التعرف على الحركة المطلوبة ({pose}). يرجى المحاولة مرة أخرى.',
  retry: 'إعادة المحاولة',
  exit: 'خروج',
  close: 'إغلاق',
  noCamera: 'لا توجد كاميرا أمامية على هذا الجهاز',
  permissionRequired: 'يلزم السماح باستخدام الكاميرا للتحقق من الوجه',
  grantPermission: 'السماح',
  success: 'تم التحقق من الوجه بنجاح',
};

export default ar;
