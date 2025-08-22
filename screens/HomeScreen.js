import React from 'react';
import { View, Text, Button, StyleSheet } from 'react-native';

export default function HomeScreen({ navigation }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Proof of Help</Text>
      <Text style={styles.subtitle}>초단기 봉사 매칭 플랫폼</Text>
      <Button title="봉사 매칭 시작하기" onPress={() => navigation.navigate('Matching')} />
      <Button title="나의 활동 기록" onPress={() => navigation.navigate('Records')} />
      <Button title="인증서 발급" onPress={() => navigation.navigate('Certificate')} />
      <Button title="관리자 화면" onPress={() => navigation.navigate('Admin')} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 8 },
  subtitle: { fontSize: 16, marginBottom: 20 }
});