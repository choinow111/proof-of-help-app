// screens/CertificateScreen.js
import React, { useEffect, useState } from 'react';
import { View, Text, Button, Alert, StyleSheet, Platform } from 'react-native';
import { supabase } from '../lib/supabase';

let jsPDF;
if (Platform.OS === 'web') {
  try { jsPDF = require('jspdf').default; } catch (_) {}
}

async function fetchMeAndRecords() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return { user: null, records: [] };

  const { data, error } = await supabase
    .from('records')
    .select('id, duration, created_at, tasks(title)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return { user: session.user, records: data || [] };
}

// PDF에 넣을 HTML(모바일용)
function renderCertificateHTML({ userEmail, totalMinutes, items }) {
  const listHtml = items.slice(0, 10).map((r) =>
    `<li>${r.tasks?.title || '(제목 없음)'} – ${r.duration}분 (${new Date(r.created_at).toLocaleDateString()})</li>`
  ).join('');
  return `
    <html><body>
      <h1>Proof of Help Certificate</h1>
      <p>사용자: ${userEmail || '(익명)'}</p>
      <p>총 봉사 시간: <b>${totalMinutes}분</b></p>
      <h3>최근 활동</h3>
      <ul>${listHtml}</ul>
      <p>발급일: ${new Date().toLocaleString()}</p>
    </body></html>
  `;
}

export default function CertificateScreen() {
  const [userEmail, setUserEmail] = useState('');
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { user, records } = await fetchMeAndRecords();
        if (!user) {
          Alert.alert('로그인이 필요합니다', '이메일 로그인 후 이용하세요.');
          return;
        }
        setUserEmail(user.email ?? '');
        setRecords(records);
        setTotal(records.reduce((a, r) => a + (r.duration || 0), 0));
      } catch (e) {
        Alert.alert('오류', e.message ?? String(e));
      }
    })();
  }, []);

  const onGenerate = async () => {
    if (!records.length) {
      Alert.alert('안내', '기록이 없습니다.');
      return;
    }
    setBusy(true);
    try {
      if (Platform.OS === 'web') {
        if (!jsPDF) throw new Error('jsPDF 로드 실패');
        const doc = new jsPDF();
        doc.setFontSize(18);
        doc.text('Proof of Help Certificate', 10, 16);
        doc.setFontSize(12);
        doc.text(`사용자: ${userEmail || '(익명)'}`, 10, 26);
        doc.text(`총 봉사 시간: ${total}분`, 10, 34);

        let y = 46;
        doc.text('최근 활동:', 10, y); y += 8;
        records.slice(0, 10).forEach((r) => {
          doc.text(`- ${r.tasks?.title || '(제목 없음)'} – ${r.duration}분 (${new Date(r.created_at).toLocaleDateString()})`, 10, y);
          y += 8;
          if (y > 280) { doc.addPage(); y = 20; }
        });

        doc.text(`발급일: ${new Date().toLocaleString()}`, 10, y + 6);
        doc.save('proof-of-help-certificate.pdf');
      } else {
        // 모바일: expo-print
        const Print = await import('expo-print');
        const html = renderCertificateHTML({ userEmail, totalMinutes: total, items: records });
        const { uri } = await Print.printToFileAsync({ html });
        // (선택) 공유
        try {
          const Sharing = await import('expo-sharing');
          if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(uri, { dialogTitle: '인증서 공유' });
          } else {
            Alert.alert('완료', `PDF 생성됨: ${uri}`);
          }
        } catch {
          Alert.alert('완료', `PDF 생성됨: ${uri}`);
        }
      }
    } catch (e) {
      Alert.alert('오류', e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>인증서 발급</Text>
      <Text>사용자: {userEmail || '(익명)'}</Text>
      <Text>총 봉사 시간: {total}분</Text>
      <View style={{ height: 12 }} />
      <Button title={busy ? '생성 중...' : 'PDF 생성'} onPress={onGenerate} disabled={busy} />
      <Text style={styles.hint}>웹은 즉시 다운로드, 앱은 PDF 파일 생성(공유 가능)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding:16, justifyContent:'center' },
  title: { fontSize:20, fontWeight:'bold', marginBottom:8 },
  hint: { marginTop:8, color:'#666' }
});