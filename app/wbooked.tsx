/* A client booked you. */
import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useLive } from '../src/logic/live';
import { P, fname } from '../src/logic/core';
import { bk } from '../src/logic/work';
import { money, whenText, whereText } from '../src/g/data';
import { openChat } from '../src/g/nav';
import { Details, Moment } from '../src/g/parts';
import { goHome } from '../src/g/touch';
import { Big, Link } from '../src/g/ui';
import { tr } from '../src/logic/lang';

export default function WBooked() {
  useLive();
  const { b } = useLocalSearchParams<{ b: string }>();
  const job = bk(b);
  const f = fname(P(job?.client || '')?.name || tr('A client'));
  return (
    <Moment
      icon="check"
      title={tr('{f} booked you', { f })}
      sub={job?.title}
      foot={
        <>
          <Big testID="wbooked-open" title={tr('Open the job')} onPress={() => (job ? router.replace(`/track/${job.id}` as any) : goHome())} />
          {job ? <Link testID="wbooked-chat" title={tr('Message {f}', { f })} color="text" h={48} style={{ marginTop: 8 }} onPress={() => openChat(job.client)} /> : null}
        </>
      }
    >
      {job ? (
        <Details
          rows={[
            [tr('What'), job.title],
            [tr('When'), whenText(job.when)],
            [tr('Where'), whereText(job) || tr('Agree the place by chat or call')],
            [tr('Price'), /\d/.test(job.price) ? tr('{price} · {f} pays you directly', { price: money(job.price), f }) : job.price],
          ]}
        />
      ) : null}
    </Moment>
  );
}
