import React from 'react';
import { View } from 'react-native';
import { similarTo } from '../api/papers';
import { RecList } from '../components/RecList';
import { useSettings } from '../settings';

export default function SimilarScreen({ route, navigation }: any) {
  const { colors } = useSettings();
  const { paper } = route.params;
  React.useEffect(() => {
    navigation.setOptions({ title: 'Similar papers' });
  }, [navigation]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <RecList
        navigation={navigation}
        deps={[paper.id]}
        fetcher={() => similarTo(paper.id, 15, paper)}
        emptyText="No similar papers found right now. Pull down to retry."
      />
    </View>
  );
}
