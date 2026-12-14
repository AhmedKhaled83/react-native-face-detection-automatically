import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  SimpleFaceValidation,
  type FaceValidationLanguage,
} from 'react-native-face-detection-automatically';

import ar from './locales/ar';
import en from './locales/en';
import type { AppTexts } from './locales/types';

// Change to 'en' for English.
const LANGUAGE: FaceValidationLanguage = 'ar';

const TEXTS: Record<FaceValidationLanguage, AppTexts> = { en, ar };

export default function App() {
  const t = TEXTS[LANGUAGE];
  const [message, setMessage] = useState<string | null>(null);

  if (message === null) {
    return (
      <SimpleFaceValidation
        language={LANGUAGE}
        onComplete={(result) => {
          // result.images: [{ pose: 'Turned Left', uri: 'file://...' }, ...]
          console.log('Captured images:', result.images);
          setMessage(
            t.completed.replace('{count}', String(result.images.length))
          );
        }}
        onCancel={() => setMessage(t.cancelled)}
      />
    );
  }

  return (
    <View style={styles.container}>
      <Text
        style={[styles.message, LANGUAGE === 'ar' ? styles.rtl : styles.ltr]}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  message: {
    fontSize: 18,
    color: '#4E5A78',
    textAlign: 'center',
  },
  rtl: {
    writingDirection: 'rtl',
  },
  ltr: {
    writingDirection: 'ltr',
  },
});
