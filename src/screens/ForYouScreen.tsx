import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { recommendFrom } from '../api/papers';
import { Header } from '../components/common';
import { RecList } from '../components/RecList';
import { getFeedSeeds } from '../db';
import { useSettings } from '../settings';

export default function ForYouScreen({ navigation }: any) {
  const { colors } = useSettings();
  const focused = useIsFocused();
  // Reload each time the tab is opened so finished papers feed it.
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    if (focused) setTick((t) => t + 1);
  }, [focused]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="For You" sub="Picked from the papers in your library" />
      <View style={{ flex: 1 }}>
        <RecList
          navigation={navigation}
          deps={[tick]}
          fetcher={async () => {
            const { positive, negative, seeds } = await getFeedSeeds();
            return recommendFrom(positive, negative, 25, seeds);
          }}
          emptyText="Add or read a few papers and recommendations on similar topics will appear here. Tap ✕ on a paper to see less like it."
        />
      </View>
    </SafeAreaView>
  );
}
