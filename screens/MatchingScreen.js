// screens/MatchingScreen.js
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Button, TextInput, FlatList, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

export default function MatchingScreen() {
  const navigation = useNavigation();

  // 필터 상태
  const [maxMinutes, setMaxMinutes] = useState(''); // "3", "5" 같은 문자열 입력
  const [interest, setInterest] = useState('');     // "환경", "사회복지" 등
  // 결과
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchTasksFromDB = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase.from('tasks').select('*').eq('is_active', true);
      if (maxMinutes) query = query.lte('duration', Number(maxMinutes));
      if (interest)   query = query.eq('interest', interest);
      const { data, error } = await query.order('id', { ascending: true });
      if (error) throw error;
      setTasks(data || []);
    } catch (e) {
      Alert.alert('오류', e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }, [maxMinutes, interest]);

  useEffect(() => {
    fetchTasksFromDB();
  }, [fetchTasksFromDB]);

  // 🔴 실시간: tasks 테이블 변경을 감지해 목록 새로고침
  useEffect(() => {
    const channel = supabase
      .channel('tasks-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (_payload) => {
        // 현재 필터 기준으로 다시 조회
        fetchTasksFromDB();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchTasksFromDB]);

  const onApplyFilter = () => fetchTasksFromDB();

  async function ensureAuthedOrGoToAuth() {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) return session.user;
    Alert.alert('로그인이 필요합니다', '이메일 로그인 후 다시 시도하세요.');
    navigation.navigate('Auth');
    return null;
  }

  async function onParticipate(task) {
    try {
      const user = await ensureAuthedOrGoToAuth();
      if (!user) return;

      const { error } = await supabase
        .from('records')
        .insert({ user_id: user.id, task_id: task.id, duration: task.duration });
      if (error) throw error;

      Alert.alert('완료', '기록이 저장되었습니다.');
      // 필요하면 Records로 이동:
      // navigation.navigate('Records');
    } catch (e) {
      Alert.alert('오류', e.message ?? String(e));
    }
  }

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.meta}>예상 시간: {item.duration}분 / 분야: {item.interest}</Text>
      <TouchableOpacity style={styles.cta} onPress={() => onParticipate(item)}>
        <Text style={styles.ctaText}>참여하기</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.header}>조건 선택</Text>
      <View style={styles.row}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text>최대 시간(분)</Text>
          <TextInput
            value={maxMinutes}
            onChangeText={setMaxMinutes}
            keyboardType="number-pad"
            placeholder="예: 5"
            style={styles.input}
          />
        </View>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text>관심 분야</Text>
          <TextInput
            value={interest}
            onChangeText={setInterest}
            placeholder="예: 환경, 사회복지"
            style={styles.input}
          />
        </View>
      </View>
      <Button title={loading ? '조회 중...' : '조건으로 조회'} onPress={onApplyFilter} disabled={loading} />

      <Text style={[styles.header, { marginTop: 16 }]}>추천 활동</Text>
      <FlatList
        data={tasks}
        keyExtractor={(it) => String(it.id)}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        contentContainerStyle={{ paddingVertical: 12 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding:16 },
  header: { fontSize:18, fontWeight:'bold', marginBottom:8 },
  row: { flexDirection:'row', marginBottom:12 },
  input: { borderWidth:1, borderColor:'#ccc', borderRadius:8, padding:10, marginTop:4 },
  card: { backgroundColor:'#f2f2f2', padding:16, borderRadius:10 },
  title: { fontSize:16, fontWeight:'600' },
  meta: { marginTop:6, color:'#666' },
  cta: { marginTop:12, backgroundColor:'#1976d2', paddingVertical:10, borderRadius:8, alignItems:'center' },
  ctaText: { color:'#fff', fontWeight:'bold' }
});