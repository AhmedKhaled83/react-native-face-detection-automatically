# react-native-face-detection-automatically

A smart face capture component for React Native. It uses the front camera to guide the user through three face poses (turn left, turn right, smile) in a random order, validates each pose in real time, and captures one photo per pose. The images are returned only when every pose has been completed.

![Screens of the face validation flow in English and Arabic: turn left, turn right, smile, captured, success](https://raw.githubusercontent.com/AhmedKhaled83/react-native-face-detection-automatically/main/docs/preview.png)

- Real-time face detection with [VisionCamera](https://react-native-vision-camera.com) + ML Kit
- Random pose order on each attempt (basic liveness check)
- Voice instructions in English and Arabic (optional)
- Automatic image compression (optional)
- Timeout and retry handling

## Installation

```sh
npm install react-native-face-detection-automatically
# or
yarn add react-native-face-detection-automatically
```

Install the required peer dependencies:

```sh
npm install react-native-vision-camera@^5 react-native-vision-camera-face-detector@^2 react-native-nitro-modules react-native-nitro-image
# or
yarn add react-native-vision-camera@^5 react-native-vision-camera-face-detector@^2 react-native-nitro-modules react-native-nitro-image
```

These versions work on the latest React Native (0.89 and newer) on both Android and iOS, with no patches.

Optional peer dependencies:

```sh
# voice instructions
npm install react-native-sound-player
# or
yarn add react-native-sound-player

# compress captured images (max 800px, JPEG 90%)
npm install @bam.tech/react-native-image-resizer
# or
yarn add @bam.tech/react-native-image-resizer
```

On iOS, run `cd ios && pod install`.

### Babel

No Babel plugin is needed. Face detection runs natively and sends results straight to JavaScript, so the library does not use worklets. The default `babel.config.js` of a React Native app works as it is:

```js
module.exports = {
  presets: ['module:@react-native/babel-preset'],
};
```

### iOS deployment target

`react-native-vision-camera-face-detector` needs iOS **15.5** or higher (Google ML Kit requirement). New React Native apps default to 15.1, which makes `pod install` fail with:

```
CocoaPods could not find compatible versions for pod "VisionCameraFaceDetector"
... they required a higher minimum deployment target.
```

In `ios/Podfile`, replace `platform :ios, min_ios_version_supported` with:

```ruby
platform :ios, '15.5'
```

Then, in Xcode, set **iOS Deployment Target** to 15.5 for your app target (or change every `IPHONEOS_DEPLOYMENT_TARGET = 15.1;` to `15.5;` in `ios/<YourApp>.xcodeproj/project.pbxproj`), and run:

```sh
cd ios && pod install --repo-update
```

### Android minSdkVersion

`react-native-vision-camera-face-detector` needs Android **minSdkVersion 26** or higher. In `android/build.gradle`:

```gradle
buildscript {
    ext {
        minSdkVersion = 26
    }
}
```

### Permissions

**Android**: add to `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.CAMERA" />
```

**iOS**: add to `Info.plist`:

```xml
<key>NSCameraUsageDescription</key>
<string>$(PRODUCT_NAME) needs access to your camera to verify your face.</string>
```

## Usage

```tsx
import { SimpleFaceValidation } from 'react-native-face-detection-automatically';

export function VerifyFaceScreen({ navigation }) {
  return (
    <SimpleFaceValidation
      language="en"
      onComplete={(result) => {
        // result.images: [{ pose: 'Turned Left', uri: 'file://...' }, ...]
        console.log(result.images);
      }}
      onCancel={() => navigation.goBack()}
    />
  );
}
```

## Props

| Prop           | Type                                     | Default         | Description                                               |
| -------------- | ---------------------------------------- | --------------- | --------------------------------------------------------- |
| `onComplete`   | `(result: FaceValidationResult) => void` | –               | Called when all poses are captured.                       |
| `onCancel`     | `() => void`                             | –               | Called when the user presses **Exit** or the **X** button. |
| `onError`      | `(message: string) => void`              | –               | Called when a pose is not detected before the timeout.    |
| `language`     | `'en' \| 'ar'`                           | `'en'`          | Language of the texts and voice instructions.             |
| `texts`        | `Partial<FaceValidationTexts>`           | –               | Override any UI text.                                     |
| `poses`        | `FacePose[]`                             | random order    | Fixed order of poses: `'Turned Left' \| 'Turned Right' \| 'Smile'`. |
| `stepTimeout`  | `number`                                 | `10000`         | Time in ms allowed for each pose.                         |
| `enableSound`  | `boolean`                                | `true`          | Play voice instructions (needs `react-native-sound-player`). |
| `primaryColor` | `string`                                 | `'#397374'`     | Color of the buttons and progress bar.                    |
| `showCloseButton` | `boolean`                             | `true`          | Show an X button on the camera screen that calls `onCancel`. |
| `style`        | `StyleProp<ViewStyle>`                   | –               | Style of the container.                                   |

### Result

```ts
type FaceValidationResult = {
  success: true;
  images: { pose: FacePose; uri: string }[];
};
```

## Examples

### `onComplete`: navigate with the images

```tsx
<SimpleFaceValidation
  onComplete={(result) => {
    navigation.replace('ProfileScreen', { images: result.images });
  }}
/>

// ProfileScreen
const { images } = route.params;
// [{ pose: 'Turned Left', uri: 'file://...' }, ...]
```

### `onComplete`: upload the images

```tsx
<SimpleFaceValidation
  onComplete={async (result) => {
    const form = new FormData();
    result.images.forEach((image, index) => {
      form.append('images', {
        uri: image.uri,
        type: 'image/jpeg',
        name: `face-${index}.jpg`,
      } as any);
    });
    await fetch('https://your-api.com/verify-face', {
      method: 'POST',
      body: form,
    });
    navigation.replace('HomeScreen');
  }}
/>
```

### `onCancel`: go back when the user presses Exit or X

```tsx
<SimpleFaceValidation onCancel={() => navigation.goBack()} />
```

### `onError`: log or report a timeout

The retry screen is still shown; `onError` only informs you.

```tsx
<SimpleFaceValidation
  onError={(message) => {
    console.log('Face validation timeout:', message);
  }}
/>
```

### `language`: Arabic or English

Changes all texts and voice instructions.

```tsx
<SimpleFaceValidation language="ar" />
<SimpleFaceValidation language="en" />
```

### `texts`: change some texts

Only the keys you pass are replaced; the rest keep the default of the selected `language`. `{pose}` in `timeoutError` is replaced with the pose instruction.

```tsx
<SimpleFaceValidation
  language="en"
  texts={{
    smile: 'Give us a big smile',
    retry: 'Try again',
    success: 'You are verified!',
  }}
/>
```

All keys: `turnLeft`, `turnRight`, `smile`, `captured`, `timeoutError`, `retry`, `exit`, `close`, `noCamera`, `permissionRequired`, `grantPermission`, `success`.

### `poses`: fixed order or fewer poses

```tsx
// Always the same order
<SimpleFaceValidation poses={['Smile', 'Turned Left', 'Turned Right']} />

// Only a smile
<SimpleFaceValidation poses={['Smile']} />
```

Without `poses`, a random order of the three poses is used on every attempt.

### `stepTimeout`: more time for each pose

```tsx
// 15 seconds per pose
<SimpleFaceValidation stepTimeout={15000} />
```

### `enableSound`: turn off the voice instructions

```tsx
<SimpleFaceValidation enableSound={false} />
```

### `primaryColor`: brand color

```tsx
<SimpleFaceValidation primaryColor="#E63946" />
```

### `showCloseButton`: hide the X button

```tsx
<SimpleFaceValidation showCloseButton={false} />
```

### `style`: container style

```tsx
<SimpleFaceValidation style={{ backgroundColor: '#000' }} />
```

### All options together

```tsx
import { SimpleFaceValidation } from 'react-native-face-detection-automatically';

export function VerifyFaceScreen({ navigation }) {
  return (
    <SimpleFaceValidation
      language="ar"
      poses={['Turned Left', 'Turned Right', 'Smile']}
      stepTimeout={12000}
      enableSound={true}
      primaryColor="#397374"
      showCloseButton={true}
      texts={{ success: 'تم التحقق بنجاح' }}
      onComplete={(result) => {
        navigation.replace('ProfileScreen', { images: result.images });
      }}
      onCancel={() => navigation.goBack()}
      onError={(message) => console.log(message)}
    />
  );
}
```

## Contributing

- [Development workflow](CONTRIBUTING.md#development-workflow)
- [Sending a pull request](CONTRIBUTING.md#sending-a-pull-request)
- [Code of conduct](CODE_OF_CONDUCT.md)

## License

MIT

---

Made with [create-react-native-library](https://github.com/callstack/react-native-builder-bob)
