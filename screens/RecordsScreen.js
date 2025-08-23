// screens/RecordsScreen.js
import React, { useEffect, useState } from 'react';
import { View, Text, Alert, StyleSheet, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

// 차트(설치 안 돼 있으면 안전하게 fallback)
let VictoryBar, VictoryChart, VictoryTheme;
try {
  ({ VictoryBar, VictoryChart, VictoryTheme } = require('victory-native'));
} catch (_) {}

export default function RecordsScreen() {
  const navigation = useNavigation();
  const [records, setRecords] = useState([]);
  const [sum, setSum] = useState(0);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        Alert.alert('로그인이 필요합니다', '이메일 로그인 후 이용하세요.');
        navigation.navigate('Auth');
        return;
      }
      setUserId(session.user.id);

      const { data, error } = await supabase
        .from('records')
        .select('id, duration, created_at, tasks(title)')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRecords(data || []);
      setSum((data || []).reduce((acc, r) => acc + (r.duration || 0), 0));
    } catch (e) {
      Alert.alert('오류', e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  // 🔴 실시간: 내 user_id에 대한 records INSERT를 감지
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel('records-realtime')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'records',
        filter: `user_id=eq.${userId}`
      }, (_payload) => {
        load();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const chartAvailable = !!VictoryBar;
  const chartData = records.slice(0, 5).map((r, idx) => ({ x: idx + 1, y: r.duration || 0 }));

  return (
    <View style={styles.container}>
      <Text style={styles.title}>나의 활동 기록</Text>
      {loading ? (
        <ActivityIndicator />
      ) : (
        <>
          <Text style={styles.total}>총 봉사 시간: {sum}분</Text>
          <View style={{ height: 16 }} />
          {records.map((r) => (
            <View key={r.id} style={styles.row}>
              <Text style={styles.rowTitle}>{r.tasks?.title || '(제목 없음)'}</Text>
              <Text style={styles.rowMeta}>
                {r.duration}분 · {new Date(r.created_at).toLocaleString()}
              </Text>
            </View>
          ))}

          <View style={{ height: 24 }} />
          <Text style={styles.subtitle}>최근 활동(상위 5개) – 분 단위</Text>
          {chartAvailable ? (
            <VictoryChart theme={VictoryTheme.material}>
              <VictoryBar data={chartData} />
            </VictoryChart>
          ) : (
            <Text style={{ color: '#666' }}>
              차트를 보려면 react-native-svg / victory-native 설치가 필요합니다.
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding:16 },
  title: { fontSize:20, fontWeight:'bold' },
  total: { marginTop:8, fontWeight:'bold' },
  row: { paddingVertical:10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor:'#ddd' },
  rowTitle: { fontWeight:'600' },
  rowMeta: { color:'#666', marginTop:4 },
  subtitle: { marginTop:8, fontWeight:'600' }
});