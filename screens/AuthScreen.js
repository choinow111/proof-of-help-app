// screens/AuthScreen.js
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Button, Alert, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabase';

export default function AuthScreen() {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sessionInfo, setSessionInfo] = useState(null);

  // 1) 앱 로드/리다이렉트 후 세션 확인
  async function refreshSession() {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) console.warn(error);
    setSessionInfo(session);
  }

  useEffect(() => {
    refreshSession();
    // 2) 로그인/로그아웃 상태 변화를 구독
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionInfo(session ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // 3) 매직 링크 보내기
  async function sendMagicLink() {
    if (!email?.includes('@')) {
      Alert.alert('이메일 확인', '올바른 이메일을 입력하세요.');
      return;
    }
    try {
      setSending(true);
      const redirectTo = process.env.EXPO_PUBLIC_REDIRECT_URL || window.location.origin;
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectTo },
      });
      if (error) throw error;
      Alert.alert('이메일 전송', '메일함에서 로그인 링크를 확인하세요.');
    } catch (e) {
      Alert.alert('전송 실패', e.message ?? String(e));
    } finally {
      setSending(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setSessionInfo(null);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>이메일 매직 링크 로그인</Text>
      {!sessionInfo ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Button title={sending ? '전송 중...' : '로그인 링크 보내기'} onPress={sendMagicLink} />
          <Text style={styles.help}>
            링크는 {process.env.EXPO_PUBLIC_REDIRECT_URL || window.location.origin} 으로 돌아옵니다.
          </Text>
        </>
      ) : (
        <>
          <Text style={styles.ok}>로그인됨: {sessionInfo.user?.email}</Text>
          <Button title="로그아웃" onPress={signOut} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding:16, gap:12, justifyContent:'center' },
  title: { fontSize:20, fontWeight:'600', marginBottom:8 },
  input: { borderWidth:1, borderColor:'#ccc', borderRadius:8, padding:12 },
  help: { color:'#666', marginTop:8 },
  ok: { color:'green', marginVertical:8 }
});