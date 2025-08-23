// screens/AdminScreen.js
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Button, Alert, FlatList, Switch, StyleSheet, Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import {
  adminListTasks,
  adminCreateTask,
  adminUpdateTask,
  adminDeleteTask,
} from '../lib/callAdmin';

// 웹은 window.confirm/alert 사용(접근성 경고 회피)
async function confirmAsync(title, message, okText = '확인', cancelText = '취소') {
  if (Platform.OS === 'web') {
    return window.confirm(`${title}\n\n${message}`);
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
      { text: okText, onPress: () => resolve(true) },
    ]);
  });
}
function showError(title, err) {
  const msg = err?.message ?? String(err);
  if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
  else Alert.alert(title, msg);
}

export default function AdminScreen() {
  const [me, setMe] = useState(null);
  const [debug, setDebug] = useState(null);
  const [loading, setLoading] = useState(false);

  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [showAll, setShowAll] = useState(false); // 🔹 비활성 포함 보기 토글

  const blank = useMemo(() => ({ id: null, title: '', duration: 5, interest: '', is_active: true }), []);
  const [form, setForm] = useState(blank);

  useEffect(() => {
    let unsub = null;
    (async () => {
      const { data: { user, session } } = await supabase.auth.getSession();
      setMe(user ? { id: user.id, email: user.email } : null);
      setDebug({
        supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
        functionsBase: process.env.EXPO_PUBLIC_FUNCTIONS_BASE || '(infer from URL)',
      });
      const { data: listener } = supabase.auth.onAuthStateChange((_e, sess) => {
        setMe(sess?.user ? { id: sess.user.id, email: sess.user.email } : null);
      });
      unsub = () => listener.subscription.unsubscribe();
    })();
    return () => unsub && unsub();
  }, []);

  async function load() {
    try {
      setLoading(true);
      const list = await adminListTasks(q?.trim() || undefined, showAll);
      const arr = Array.isArray(list) ? list : (Array.isArray(list?.data) ? list.data : []);
      setRows(arr);
    } catch (e) {
      console.warn('[LIST ERROR]', e?.message ?? e);
      showError('조회 실패', e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { load(); }, [showAll]); // 🔹 토글 바뀌면 재조회

  async function save() {
    try {
      if (!form.title.trim()) return showError('유효성', new Error('제목을 입력하세요.'));
      if (!form.interest.trim()) return showError('유효성', new Error('관심 분야를 입력하세요.'));
      if (!(Number(form.duration) > 0)) return showError('유효성', new Error('시간(분)은 1 이상이어야 합니다.'));
      setLoading(true);
      const payload = {
        title: form.title.trim(),
        duration: Number(form.duration),
        interest: form.interest.trim(),
        is_active: !!form.is_active,
      };
      if (form.id == null) {
        await adminCreateTask(payload);
        if (Platform.OS === 'web') window.alert('등록 완료: 활동이 추가되었습니다.');
        else Alert.alert('등록 완료', '활동이 추가되었습니다.');
      } else {
        await adminUpdateTask(form.id, payload);
        if (Platform.OS === 'web') window.alert('수정 완료: 활동이 수정되었습니다.');
        else Alert.alert('수정 완료', '활동이 수정되었습니다.');
      }
      setForm(blank);
      await load();
    } catch (e) {
      showError('저장 실패', e);
    } finally {
      setLoading(false);
    }
  }

  async function deactivate(row) {
    const ok = await confirmAsync('비활성화', `"${row.title}" 활동을 비활성화할까요?`);
    if (!ok) return;
    try {
      setLoading(true);
      await adminUpdateTask(row.id, { is_active: false });
      await load();
    } catch (e) {
      showError('변경 실패', e);
    } finally {
      setLoading(false);
    }
  }

  async function removeHard(row) {
    const ok = await confirmAsync('삭제', `"${row.title}" 활동을 삭제할까요? (되돌릴 수 없음)`);
    if (!ok) return;
    try {
      setLoading(true);
      await adminDeleteTask(row.id);
      await load();
    } catch (e) {
      showError('삭제 실패', e);
    } finally {
      setLoading(false);
    }
  }

  function edit(row) {
    setForm({
      id: row.id,
      title: row.title,
      duration: String(row.duration ?? 5),
      interest: row.interest ?? '',
      is_active: !!row.is_active,
    });
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.h1}>관리자 활동 관리</Text>

      <View style={styles.card}>
        <Text>로그인: {me?.email ?? '로그인 필요'}</Text>
        <Text selectable>ID: {me?.id ?? '-'}</Text>
        <Text selectable style={{ color: '#666', marginTop: 4 }}>
          functions: {debug?.functionsBase ?? ''}
        </Text>

        {/* 🔹 비활성 포함 보기 토글 */}
        <View style={[styles.row, { alignItems: 'center', marginTop: 8 }]}>
          <Text style={{ marginRight: 8 }}>비활성 포함 보기</Text>
          <Switch value={showAll} onValueChange={setShowAll} />
          <View style={{ flex: 1 }} />
          <Button title={loading ? '조회 중...' : '새로고침'} onPress={load} />
        </View>
      </View>

      <View style={[styles.row, { marginBottom: 8 }]}>
        <TextInput
          style={[styles.input, { flex: 1, marginRight: 8 }]}
          placeholder="제목 검색"
          value={q}
          onChangeText={setQ}
          onSubmitEditing={load}
        />
        <Button title={loading ? '조회...' : '검색'} onPress={load} />
      </View>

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

      <Text style={[styles.h2, { marginTop: 8 }]}>활동 목록{showAll ? ' (전체)' : ' (활성만)'}</Text>
      <FlatList
        style={{ marginTop: 6 }}
        data={rows}
        keyExtractor={(it, idx) => String(it?.id ?? idx)}
        renderItem={({ item }) => (
          <View style={styles.listItem}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '600' }}>{item?.title ?? '(제목 없음)'}</Text>
              <Text style={{ color: '#666' }}>{item?.duration}분 · {item?.interest}</Text>
              <Text style={{ color: '#999', marginTop: 4 }}>
                ID: {item?.id} · {item?.is_active ? '활성' : '비활성'}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Button title="수정" onPress={() => edit(item)} />
              <View style={{ width: 8 }} />
              <Button title="비활성화" color="#c00" onPress={() => deactivate(item)} />
              <View style={{ width: 8 }} />
              <Button title="삭제" color="#900" onPress={() => removeHard(item)} />
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={{ color: '#666' }}>등록된 활동이 없습니다.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16 },
  h1: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  h2: { fontSize: 16, fontWeight: '600', marginBottom: 6 },
  row: { flexDirection: 'row' },
  input: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 8, backgroundColor: 'white',
  },
  label: { width: 80, paddingTop: 10, color: '#333' },
  flex1: { flex: 1 },
  card: { backgroundColor: '#f5f5f7', padding: 12, borderRadius: 10, marginVertical: 8 },
  listItem: {
    backgroundColor: '#f7f7f7', borderRadius: 10, padding: 12,
    marginBottom: 8, flexDirection: 'row', alignItems: 'center'
  }
});