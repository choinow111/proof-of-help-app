// screens/AdminScreen.js
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Button, Alert, FlatList, Switch, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabase';
import {
  adminListTasks,
  adminCreateTask,
  adminUpdateTask,
  adminDeleteTask
} from '../lib/callAdmin';

export default function AdminScreen() {
  const [me, setMe] = useState(null);          // { id, email }
  const [debug, setDebug] = useState(null);    // URL/Functions base 등 확인용
  const [loading, setLoading] = useState(false);

  // 목록/검색 상태
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');

  // 에디트 폼 상태 (신규/수정 공용)
  const blank = useMemo(() => ({ id: null, title: '', duration: 5, interest: '', is_active: true }), []);
  const [form, setForm] = useState(blank);

  // 1) 현재 로그인 사용자/환경 디버그
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setMe(user ? { id: user.id, email: user.email } : null);

      setDebug({
        supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
        functionsBase: process.env.EXPO_PUBLIC_FUNCTIONS_BASE || '(infer from URL)',
      });
    })();
  }, []);

  // 2) 목록 로드
  async function load() {
    try {
      setLoading(true);
      const data = await adminListTasks(q?.trim() || undefined);
      setRows(data || []);
    } catch (e) {
      Alert.alert('조회 실패', e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []); // 최초 1회

  // 3) 저장(신규/수정)
  async function save() {
    try {
      if (!form.title.trim()) return Alert.alert('유효성', '제목을 입력하세요.');
      if (!form.interest.trim()) return Alert.alert('유효성', '관심 분야를 입력하세요.');
      if (!(Number(form.duration) > 0)) return Alert.alert('유효성', 'duration은 1 이상이어야 합니다.');

      setLoading(true);
      const payload = {
        title: form.title.trim(),
        duration: Number(form.duration),
        interest: form.interest.trim(),
        is_active: !!form.is_active,
      };

      if (form.id == null) {
        await adminCreateTask(payload);
        Alert.alert('등록 완료', '활동이 추가되었습니다.');
      } else {
        await adminUpdateTask(form.id, payload);
        Alert.alert('수정 완료', '활동이 수정되었습니다.');
      }
      setForm(blank);
      await load();
    } catch (e) {
      Alert.alert('저장 실패', e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }

  // 4) 삭제
  async function remove(row) {
    Alert.alert('삭제 확인', `"${row.title}" 활동을 삭제할까요?`, [
  async function remove(row) {
    Alert.alert('비활성화', `"${row.title}" 활동을 비활성화할까요? (매칭에서 숨김)`, [
       { text: '취소', style: 'cancel' },
      {text: '확인', onPress: async () => {
           try {
             setLoading(true);
            await adminDeleteTask(row.id);
            await adminUpdateTask(row.id, {
              title: row.title,
              duration: row.duration,
              interest: row.interest,
              is_active: false,       // 👈 핵심: 비활성화
            });
             await load();
           } catch (e) {
            Alert.alert('삭제 실패', e.message ?? String(e));
            Alert.alert('변경 실패', e.message ?? String(e));
           } finally {
             setLoading(false);
           }
         }
       }
     ]);

  // 5) 수정 모드 진입
  function edit(row) {
    setForm({
      id: row.id,
      title: row.title,
      duration: String(row.duration ?? 5),
      interest: row.interest ?? '',
      is_active: !!row.is_active,
    });
    // 스크롤 상단에서 폼 보이게 하는 등의 UX는 필요 시 추가
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.h1}>관리자 활동 관리</Text>

      {/* 로그인 사용자 & 환경 디버그 */}
      <View style={styles.card}>
        <Text>로그인: {me?.email ?? '로그인 필요'}</Text>
        <Text selectable>ID: {me?.id ?? '-'}</Text>
        <Text selectable style={{ color: '#666', marginTop: 4 }}>
          functions: {debug?.functionsBase ?? ''}
        </Text>
      </View>

      {/* 검색/새로고침 */}
      <View style={[styles.row, { gap: 8 }]}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          placeholder="제목 검색"
          value={q}
          onChangeText={setQ}
        />
        <Button title={loading ? '조회...' : '검색'} onPress={load} />
      </View>

      {/* 등록/수정 폼 */}
      <View style={styles.card}>
        <Text style={styles.h2}>{form.id == null ? '새 활동 등록' : `활동 수정 (#${form.id})`}</Text>
        <View style={styles.row}>
          <Text style={styles.label}>제목</Text>
          <TextInput
            style={[styles.input, styles.flex1]}
            value={form.title}
            onChangeText={(v) => setForm((s) => ({ ...s, title: v }))}
            placeholder="예) 5분 문서 읽어주기"
          />
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>시간(분)</Text>
          <TextInput
            style={[styles.input, styles.flex1]}
            value={String(form.duration)}
            onChangeText={(v) => setForm((s) => ({ ...s, duration: v.replace(/[^0-9]/g, '') }))}
            keyboardType="number-pad"
            placeholder="예) 5"
          />
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>분야</Text>
          <TextInput
            style={[styles.input, styles.flex1]}
            value={form.interest}
            onChangeText={(v) => setForm((s) => ({ ...s, interest: v }))}
            placeholder="예) 사회복지"
          />
        </View>
        <View style={[styles.row, { alignItems: 'center' }]}>
          <Text style={styles.label}>활성화</Text>
          <Switch
            value={!!form.is_active}
            onValueChange={(v) => setForm((s) => ({ ...s, is_active: v }))}
          />
          <View style={{ flex: 1 }} />
          <Button title={form.id == null ? '등록' : '수정 저장'} onPress={save} />
          {form.id != null && (
            <View style={{ marginLeft: 8 }}>
              <Button title="취소" onPress={() => setForm(blank)} />
            </View>
          )}
        </View>
      </View>

      {/* 목록 */}
      <Text style={[styles.h2, { marginTop: 8 }]}>활동 목록</Text>
      <FlatList
        style={{ marginTop: 6 }}
        data={rows}
        keyExtractor={(it) => String(it.id)}
        renderItem={({ item }) => (
          <View style={styles.listItem}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '600' }}>{item.title}</Text>
              <Text style={{ color: '#666' }}>{item.duration}분 · {item.interest}</Text>
              <Text style={{ color: '#999', marginTop: 4 }}>ID: {item.id} · {item.is_active ? '활성' : '비활성'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="수정" onPress={() => edit(item)} />
              <Button title="삭제" color="#c00" onPress={() => remove(item)} />
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={{ color: '#666' }}>등록된 활동이 없습니다.</Text>}
      />
    </View>
  );


        // screens/AdminScreen.js 하단부의 StyleSheet 부분 전체 교체
const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16 },
  h1: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  h2: { fontSize: 16, fontWeight: '600', marginBottom: 6 },
  row: { flexDirection: 'row' },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'white',
  },
  label: { width: 80, paddingTop: 10, color: '#333' },
  flex1: { flex: 1 },
  card: { backgroundColor: '#f5f5f7', padding: 12, borderRadius: 10, marginVertical: 8 },
  listItem: {
    backgroundColor: '#f7f7f7',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center'
  } // ← 마지막 항목이면 쉼표 없어도 됨 (다음 속성 있으면 쉼표 필수)
}); // ← StyleSheet.create 닫힘. 이 아래에 불필요한 “});” 가 또 있으면 삭제!