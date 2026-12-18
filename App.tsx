import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ForYouScreen from './src/screens/ForYouScreen';
import LibraryScreen from './src/screens/LibraryScreen';
import PaperScreen from './src/screens/PaperScreen';
import ReaderScreen from './src/screens/ReaderScreen';
import SearchScreen from './src/screens/SearchScreen';
import StatsScreen from './src/screens/StatsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import SimilarScreen from './src/screens/SimilarScreen';
import { PdfConverterHost } from './src/pdf/PdfConverter';
import { SettingsProvider, useSettings } from './src/settings';
import { installGlobalLogging } from './src/log';

installGlobalLogging();

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function Tabs() {
  const { colors } = useSettings();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.sub,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarIcon: ({ color, focused, size }) => {
          const icons: Record<string, [any, any]> = {
            Library: ['library', 'library-outline'],
            Search: ['search', 'search-outline'],
            'For You': ['sparkles', 'sparkles-outline'],
            Stats: ['stats-chart', 'stats-chart-outline'],
            Settings: ['settings', 'settings-outline'],
          };
          const [on, off] = icons[route.name];
          return <Ionicons name={focused ? on : off} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Library" component={LibraryScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen name="For You" component={ForYouScreen} />
      <Tab.Screen name="Stats" component={StatsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

function Root() {
  const { colors, theme } = useSettings();
  const base = theme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <NavigationContainer
      theme={{ ...base, colors: { ...base.colors, background: colors.bg, card: colors.card, text: colors.text, border: colors.border, primary: colors.accent } }}
    >
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <Stack.Navigator screenOptions={{ headerShadowVisible: false, headerTitleStyle: { fontSize: 15 } }}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen name="Paper" component={PaperScreen} options={{ title: 'Paper' }} />
        <Stack.Screen name="Reader" component={ReaderScreen} />
        <Stack.Screen name="Similar" component={SimilarScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <View style={{ flex: 1 }}>
          <Root />
          <PdfConverterHost />
        </View>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
