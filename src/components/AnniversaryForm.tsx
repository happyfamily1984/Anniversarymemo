import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { formatDate, nextOccurrence, parseYMD, toYMDString, ymdToDate } from '../lib/dates';
import { formatLunar, lunarToSolarExact, solarToLunar } from '../lib/lunar';
import { addFamily, addPerson, deletePerson } from '../lib/group';
import { NOTIFY_HOUR } from '../lib/notifications';
import type { AnniversaryInput, CalendarType, Family, Person, RepeatType } from '../lib/types';
import { Avatar, DEFAULT_PROFILE, ProfileModal } from './Profile';
import { Button, Chip, colors, familyColor, Field, Input, useBottomSpace } from './ui';

type Props = {
  groupCode: string;
  families: Family[];
  people: Person[];
  initial?: Partial<AnniversaryInput>;
  submitLabel: string;
  onSubmit: (input: AnniversaryInput) => Promise<void>;
  onDelete?: () => void;
};

export function AnniversaryForm({ groupCode, families, people, initial, submitLabel, onSubmit, onDelete }: Props) {
  const bottomSpace = useBottomSpace(40);
  const [familyId, setFamilyId] = useState(initial?.familyId ?? families[0]?.id ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [date, setDate] = useState(initial?.date ?? toYMDString(new Date()));
  const [memo, setMemo] = useState(initial?.memo ?? '');
  const [repeat, setRepeat] = useState<RepeatType>(initial?.repeat ?? 'yearly');
  const [calendar, setCalendar] = useState<CalendarType>(initial?.calendar ?? 'solar');
  const [leapMonth, setLeapMonth] = useState(!!initial?.leapMonth);
  // 음력 날짜 입력칸 (년/월/일)
  const initLunar = parseYMD(initial?.calendar === 'lunar' && initial.date ? initial.date : toYMDString(new Date()));
  const [lunarY, setLunarY] = useState(String(initLunar.y));
  const [lunarM, setLunarM] = useState(String(initLunar.m));
  const [lunarD, setLunarD] = useState(String(initLunar.d));

  const lunarYMD = { y: Number(lunarY), m: Number(lunarM), d: Number(lunarD) };
  const lunarSolar = calendar === 'lunar' ? lunarToSolarExact(lunarYMD, leapMonth) : null;
  const lunarString = `${lunarY.padStart(4, '0')}-${lunarM.padStart(2, '0')}-${lunarD.padStart(2, '0')}`;

  const switchCalendar = (next: CalendarType) => {
    if (next === calendar) return;
    if (next === 'lunar') {
      // 지금 고른 양력 날짜를 음력으로 바꿔서 채워 준다
      const conv = solarToLunar(parseYMD(date));
      if (conv) {
        setLunarY(String(conv.lunar.y));
        setLunarM(String(conv.lunar.m));
        setLunarD(String(conv.lunar.d));
        setLeapMonth(conv.leapMonth);
      }
    } else if (lunarSolar) {
      setDate(`${lunarSolar.y}-${String(lunarSolar.m).padStart(2, '0')}-${String(lunarSolar.d).padStart(2, '0')}`);
    }
    setCalendar(next);
  };
  const [personIds, setPersonIds] = useState<string[]>(initial?.personIds ?? []);

  const [addingPerson, setAddingPerson] = useState(false);

  const togglePerson = (id: string) =>
    setPersonIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const confirmDeletePerson = (p: Person) =>
    Alert.alert(`'${p.name}' 삭제`, '인물 목록에서 지울까요? 다른 기념일에서도 표시되지 않아요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          setPersonIds((prev) => prev.filter((x) => x !== p.id));
          deletePerson(groupCode, p.id).catch(() => {});
        },
      },
    ]);
  const [showPicker, setShowPicker] = useState(false);
  const [newFamilyOpen, setNewFamilyOpen] = useState(families.length === 0);
  const [newFamilyName, setNewFamilyName] = useState('');
  const [addingFamily, setAddingFamily] = useState(false);
  const [saving, setSaving] = useState(false);

  const onPickDate = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowPicker(false);
    if (event.type === 'set' && selected) setDate(toYMDString(selected));
  };

  const createFamily = async () => {
    const name = newFamilyName.trim();
    if (!name) return;
    setAddingFamily(true);
    try {
      const id = await addFamily(groupCode, name);
      setFamilyId(id);
      setNewFamilyName('');
      setNewFamilyOpen(false);
    } catch (e) {
      Alert.alert('가족을 추가하지 못했어요', String((e as Error).message));
    } finally {
      setAddingFamily(false);
    }
  };

  const submit = async () => {
    if (!familyId) return Alert.alert('가족을 선택해 주세요');
    if (!title.trim()) return Alert.alert('기념일명을 입력해 주세요');
    if (calendar === 'lunar' && !lunarSolar) {
      return Alert.alert('음력 날짜를 확인해 주세요', '없는 날짜이거나 지원 범위(1000~2050년)를 벗어났어요. 윤달 여부도 확인해 주세요.');
    }
    setSaving(true);
    try {
      // 목록에서 지워진 인물은 저장 시 제외
      const known = personIds.filter((id) => people.some((p) => p.id === id));
      if (calendar === 'lunar') {
        await onSubmit({
          familyId,
          title: title.trim(),
          date: lunarString,
          calendar: 'lunar',
          leapMonth,
          memo: memo.trim(),
          repeat,
          personIds: known,
        });
      } else {
        await onSubmit({ familyId, title: title.trim(), date, calendar: 'solar', leapMonth: false, memo: memo.trim(), repeat, personIds: known });
      }
    } catch (e) {
      Alert.alert('저장하지 못했어요', String((e as Error).message));
      setSaving(false);
    }
  };

  const nextLunarSolar =
    calendar === 'lunar' && lunarSolar
      ? nextOccurrence({ date: lunarString, repeat: 'yearly', calendar: 'lunar', leapMonth })
      : null;
  const repeatHelp =
    calendar === 'lunar'
      ? repeat === 'yearly'
        ? `매년 ${formatLunar(lunarYMD, leapMonth)}이 되는 양력 날짜 오전 ${NOTIFY_HOUR}시에 알려드려요.` +
          (nextLunarSolar ? ` (다음: ${formatDate(nextLunarSolar)})` : '')
        : `${lunarSolar ? formatDate(lunarSolar) : '그 날'} 오전 ${NOTIFY_HOUR}시에 한 번만 알려드려요.`
      : repeat === 'yearly'
        ? `매년 이 날짜 오전 ${NOTIFY_HOUR}시에 알려드려요.`
        : `이 날짜 오전 ${NOTIFY_HOUR}시에 한 번만 알려드려요.`;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: bottomSpace }]} keyboardShouldPersistTaps="handled">
        <Field label="누구네 가족인가요?">
          <View style={styles.chips}>
            {families.map((f, i) => (
              <Chip
                key={f.id}
                label={f.name}
                color={familyColor(i)}
                selected={f.id === familyId}
                onPress={() => setFamilyId(f.id)}
              />
            ))}
            <Chip label="＋ 새 가족" color={colors.subtext} onPress={() => setNewFamilyOpen((v) => !v)} />
          </View>
          {newFamilyOpen ? (
            <View style={styles.newFamilyRow}>
              <Input
                style={{ flex: 1 }}
                placeholder="예) 큰집, 외가, 우리집"
                value={newFamilyName}
                onChangeText={setNewFamilyName}
                onSubmitEditing={createFamily}
                returnKeyType="done"
              />
              <Button title="추가" onPress={createFamily} loading={addingFamily} style={{ marginLeft: 8 }} />
            </View>
          ) : null}
        </Field>

        <Field label="해당 인물 (여러 명 선택 가능)">
          <View style={styles.chips}>
            {people.map((p) => {
              const on = personIds.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  onPress={() => togglePerson(p.id)}
                  onLongPress={() => confirmDeletePerson(p)}
                  style={[styles.person, on && { borderColor: p.color, backgroundColor: colors.card }]}
                >
                  <Avatar emoji={p.emoji} color={p.color} size={28} />
                  <Text style={[styles.personName, on && { color: p.color }]}>{p.name}</Text>
                  <Text style={[styles.check, { color: on ? p.color : colors.border }]}>{on ? '✔' : '○'}</Text>
                </Pressable>
              );
            })}
            <Chip label="＋ 인물 추가" color={colors.subtext} onPress={() => setAddingPerson(true)} />
          </View>
          {people.length > 0 ? <Text style={styles.help}>길게 누르면 목록에서 지울 수 있어요.</Text> : null}
        </Field>

        <Field label="기념일명">
          <Input placeholder="예) 할머니 생신, 결혼기념일" value={title} onChangeText={setTitle} maxLength={40} />
        </Field>

        <Field label="날짜">
          <View style={[styles.segment, { marginBottom: 10 }]}>
            {(
              [
                ['solar', '양력'],
                ['lunar', '음력'],
              ] as const
            ).map(([value, label]) => (
              <Pressable
                key={value}
                onPress={() => switchCalendar(value)}
                style={[styles.segmentItem, calendar === value && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, calendar === value && styles.segmentTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {calendar === 'lunar' ? (
            <View>
              <View style={styles.lunarRow}>
                <Input value={lunarY} onChangeText={(t) => setLunarY(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} style={styles.lunarYear} />
                <Text style={styles.lunarUnit}>년</Text>
                <Input value={lunarM} onChangeText={(t) => setLunarM(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} style={styles.lunarSmall} />
                <Text style={styles.lunarUnit}>월</Text>
                <Input value={lunarD} onChangeText={(t) => setLunarD(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} style={styles.lunarSmall} />
                <Text style={styles.lunarUnit}>일</Text>
                <Pressable onPress={() => setLeapMonth((v) => !v)} style={[styles.leapChip, leapMonth && styles.leapChipOn]}>
                  <Text style={[styles.leapText, leapMonth && { color: '#fff' }]}>윤달</Text>
                </Pressable>
              </View>
              <Text style={[styles.help, !lunarSolar && { color: colors.danger }]}>
                {lunarSolar
                  ? `${formatLunar(lunarYMD, leapMonth, true)} = 양력 ${formatDate(lunarSolar)}`
                  : '없는 음력 날짜예요. 날짜와 윤달 여부를 확인해 주세요.'}
              </Text>
            </View>
          ) : (
          <>
          <Pressable style={styles.dateButton} onPress={() => setShowPicker((v) => !v)}>
            <Text style={styles.dateText}>{formatDate(parseYMD(date))}</Text>
            <Text style={styles.dateHint}>{showPicker && Platform.OS === 'ios' ? '닫기' : '변경'}</Text>
          </Pressable>
          {showPicker ? (
            <DateTimePicker
              value={ymdToDate(parseYMD(date))}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              locale="ko-KR"
              onChange={onPickDate}
            />
          ) : null}
          </>
          )}
        </Field>

        <Field label="알림">
          <View style={styles.segment}>
            {(
              [
                ['yearly', '매년 반복'],
                ['once', '1회성'],
              ] as const
            ).map(([value, label]) => (
              <Pressable
                key={value}
                onPress={() => setRepeat(value)}
                style={[styles.segmentItem, repeat === value && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, repeat === value && styles.segmentTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.help}>{repeatHelp}</Text>
        </Field>

        <Field label="내용">
          <Input
            placeholder="선물 아이디어, 장소, 메모 등"
            value={memo}
            onChangeText={setMemo}
            multiline
            style={{ minHeight: 110, textAlignVertical: 'top' }}
          />
        </Field>

        <Button title={submitLabel} onPress={submit} loading={saving} />
        {onDelete ? <Button title="삭제" variant="danger" onPress={onDelete} style={{ marginTop: 12 }} /> : null}

        <ProfileModal
          visible={addingPerson}
          initial={{ nickname: '', ...DEFAULT_PROFILE }}
          title="인물 추가"
          namePlaceholder="예) 할머니, 첫째, 막내삼촌"
          submitLabel="추가"
          onClose={() => setAddingPerson(false)}
          onSubmit={async (p) => {
            const id = await addPerson(groupCode, { name: p.nickname, emoji: p.emoji, color: p.color });
            setPersonIds((prev) => [...prev, id]);
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 60 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 999,
    paddingLeft: 4,
    paddingRight: 12,
    paddingVertical: 4,
    marginRight: 8,
    marginBottom: 8,
  },
  personName: { fontSize: 14, fontWeight: '600', color: colors.text, marginLeft: 6 },
  check: { fontSize: 14, fontWeight: '800', marginLeft: 6 },
  newFamilyRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  dateButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  dateText: { fontSize: 16, color: colors.text, fontWeight: '600' },
  dateHint: { fontSize: 14, color: colors.primary, fontWeight: '600' },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    padding: 4,
  },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segmentActive: { backgroundColor: colors.card },
  segmentText: { fontSize: 15, fontWeight: '600', color: colors.subtext },
  segmentTextActive: { color: colors.primary },
  lunarRow: { flexDirection: 'row', alignItems: 'center' },
  lunarYear: { width: 78, textAlign: 'center', paddingHorizontal: 6 },
  lunarSmall: { width: 52, textAlign: 'center', paddingHorizontal: 6 },
  lunarUnit: { fontSize: 15, color: colors.text, marginHorizontal: 6 },
  leapChip: {
    marginLeft: 'auto',
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  leapChipOn: { backgroundColor: colors.primary },
  leapText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  help: { fontSize: 13, color: colors.subtext, marginTop: 8 },
});
