/**
 * Share card for "Udostępnij mój fragment". Provisional template – TODO(spec §17 "szablony grafik").
 * Accepts ONLY FragmentCardData (own heading/body/title) – no report object, no other members.
 */
import React, { forwardRef } from 'react';
import { View } from 'react-native';
import { Text } from '../components/Text';
import { PROVISIONAL_SHARE_CARD } from './config';
import { copy } from './copy';
import type { FragmentCardData } from './shareFragment';
import { Icon } from '../components/Icon';

const C = PROVISIONAL_SHARE_CARD;

const FragmentCard = forwardRef<React.ComponentRef<typeof View>, { data: FragmentCardData }>(({ data }, ref) => (
  <View
    ref={ref}
    collapsable={false}
    testID="fragment-card"
    style={{ width: C.width, minHeight: C.height, backgroundColor: C.background, padding: 20, gap: 10, justifyContent: 'space-between' }}>
    <View style={{ gap: 10 }}>
      <Text style={{ color: C.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>{copy.reports.shareTitle.toUpperCase()}</Text>
      {data.periodLabel ? <Text style={{ color: '#a9a4c2', fontSize: 12 }}>{data.periodLabel}</Text> : null}
      {data.title ? (
        <View style={{ alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1, borderColor: C.accent, paddingHorizontal: 10, paddingVertical: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="trophy" size={14} color={C.accent} />
            <Text style={{ color: C.accent, fontWeight: '800' }}>{data.title}</Text>
          </View>
        </View>
      ) : null}
      <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>{data.heading}</Text>
      <Text style={{ color: '#f4f2ff', fontSize: 14, lineHeight: 20 }}>{data.body}</Text>
    </View>
    <Text style={{ color: '#6f6a88', fontSize: 10 }}>{copy.reports.shareFooter}</Text>
  </View>
));

export default FragmentCard;
