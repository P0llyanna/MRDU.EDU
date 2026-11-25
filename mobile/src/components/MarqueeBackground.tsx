import React, { useEffect, useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

const ROW_HEIGHT = 30;
const PHRASE = 'attendance · task · deadline · assignment · reminders · ';
const ROW_TEXT = PHRASE.repeat(6);
const MARQUEE_DURATION_MS = 100_000;

export const MarqueeBackground: React.FC = () => {
  const [containerHeight, setContainerHeight] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);

  const rowCount = useMemo(() => {
    if (containerHeight <= 0) return 24;
    return Math.max(Math.ceil(containerHeight / ROW_HEIGHT), 1);
  }, [containerHeight]);

  useEffect(() => {
    if (reducedMotion) {
      progress.value = 0;
      return;
    }

    progress.value = 0;
    progress.value = withRepeat(
      withTiming(1, {
        duration: MARQUEE_DURATION_MS,
        easing: Easing.linear,
      }),
      -1,
      false
    );
  }, [progress, reducedMotion]);

  const ltrStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress.value - 1) * trackWidth }],
  }));

  const rtlStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -progress.value * trackWidth }],
  }));

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0 && h !== containerHeight) {
      setContainerHeight(h);
    }
  };

  const handleTextLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 1) {
      setTrackWidth(w);
    }
  };

  return (
    <View
      onLayout={handleContainerLayout}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.container}
    >
      {Array.from({ length: rowCount }, (_, i) => {
        const isLeftToRight = i % 2 === 0;
        return (
          <View key={i} style={styles.row}>
            <Animated.View style={[styles.track, isLeftToRight ? ltrStyle : rtlStyle]}>
              <Text
                onLayout={i === 0 ? handleTextLayout : undefined}
                style={styles.text}
              >
                {ROW_TEXT}
              </Text>
              <Text style={styles.text}>{ROW_TEXT}</Text>
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    justifyContent: 'flex-start',
  },
  row: {
    width: '100%',
    height: ROW_HEIGHT,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
  },
  track: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 20,
    lineHeight: ROW_HEIGHT,
    fontWeight: '400',
    color: 'rgba(200, 204, 208, 0.65)',
    flexShrink: 0,
  },
});

export default MarqueeBackground;
