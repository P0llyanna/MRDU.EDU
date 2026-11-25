import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

const LoadingFallback: React.FC = () => (
  <View style={styles.fallback}>
    <ActivityIndicator size="small" color="#059669" />
  </View>
);

export const ParticleHeroLoader: React.FC = () => {
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  if (!isClient) {
    return <LoadingFallback />;
  }

  return (
    <WithSkiaWeb
      opts={{
        locateFile: (file) => `/${file}`,
      }}
      getComponent={() => import('./ParticleHero')}
      fallback={<LoadingFallback />}
    />
  );
};

const styles = StyleSheet.create({
  fallback: {
    flex: 1,
    width: '100%',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default ParticleHeroLoader;
