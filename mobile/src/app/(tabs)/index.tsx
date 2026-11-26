import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ParticleHeroLoader } from '@/components/ParticleHeroLoader';
import { TopNavBar } from '@/components/TopNavBar';
import { BottomTabInset } from '@/constants/theme';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.heroWrapper}>
          <ParticleHeroLoader />
        </View>
      </SafeAreaView>
      <TopNavBar />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  safeArea: {
    flex: 1,
    paddingBottom: BottomTabInset,
  },
  heroWrapper: {
    flex: 1,
    width: '100%',
  },
});
