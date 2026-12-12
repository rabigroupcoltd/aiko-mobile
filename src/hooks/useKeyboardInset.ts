import { useEffect, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform } from 'react-native';

/**
 * How much of the screen the on-screen keyboard covers, measured from the
 * bottom edge of the screen (0 when it is closed).
 *
 * Android apps draw edge-to-edge, so the window no longer shrinks when the
 * keyboard opens and KeyboardAvoidingView cannot help: a screen that has a
 * text field at the bottom pads itself by this amount instead.
 */
export function useKeyboardInset(bottomInset = 0): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      if (ios) animate(e.duration);
      // iOS reports the full height from the screen edge. Android leaves out
      // the navigation bar, which the keyboard also covers.
      setInset(ios ? e.endCoordinates.height : e.endCoordinates.height + bottomInset);
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      if (ios) animate(e.duration);
      setInset(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [bottomInset]);

  return inset;
}

function animate(duration?: number) {
  LayoutAnimation.configureNext({
    duration: duration || 250,
    update: { type: LayoutAnimation.Types.keyboard },
  });
}
