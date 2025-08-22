import AdminScreen from './screens/AdminScreen';
import React, { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { Button } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import HomeScreen from './screens/HomeScreen';
import MatchingScreen from './screens/MatchingScreen';
import RecordsScreen from './screens/RecordsScreen';
import CertificateScreen from './screens/CertificateScreen';
import AuthScreen from './screens/AuthScreen';
import { supabase } from './lib/supabase';

const Stack = createNativeStackNavigator();

const linking = {
  prefixes: [Linking.createURL('/'), 'http://localhost:19006', 'https://localhost:19006'],
  config: {
    screens: {
      Home: '',
      Matching: 'matching',
      Records: 'records',
      Certificate: 'certificate',
      Auth: 'auth'
    }
  }
};

export default function App() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => setSession(sess));
    return () => sub.subscription?.unsubscribe();
  }, []);

  return (
    <NavigationContainer linking={linking}>
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={({ navigation }) => ({
          headerRight: () =>
            session ? (
              <Button
                title="로그아웃"
                onPress={async () => {
                  await supabase.auth.signOut();
                  navigation.navigate('Home');
                }}
              />
            ) : (
              <Button title="로그인" onPress={() => navigation.navigate('Auth')} />
            )
        })}
      >
        <Stack.Screen name="Admin" component={AdminScreen} options={{ title: '관리자' }} />
        <Stack.Screen name="Home" component={HomeScreen} options={{ title: 'Proof of Help' }} />
        <Stack.Screen name="Matching" component={MatchingScreen} options={{ title: '봉사 매칭' }} />
        <Stack.Screen name="Records" component={RecordsScreen} options={{ title: '활동 기록' }} />
        <Stack.Screen name="Certificate" component={CertificateScreen} options={{ title: '인증서 발급' }} />
        <Stack.Screen name="Auth" component={AuthScreen} options={{ title: '로그인' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}