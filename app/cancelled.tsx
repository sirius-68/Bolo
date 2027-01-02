/* A job was cancelled: say so plainly, and offer the way forward. */
import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { P, fname, postById } from '../src/logic/core';
import { useLive } from '../src/logic/live';
import { openRequestOf } from '../src/g/nav';
import { Moment } from '../src/g/parts';
import { goHome } from '../src/g/touch';
import { Big, Link } from '../src/g/ui';
import { tr } from '../src/logic/lang';

/** `post`: the request that is open again, for the client who still needs someone. */
export default function Cancelled() {
  useLive();
  const { who, need, work, post } = useLocalSearchParams<{ who?: string; need?: string; work?: string; post?: string }>();
  const f = who ? fname(P(who)?.name || '') : '';
  const po = post ? postById(post) : undefined;
  const open = !!po && po.status === 'open';
  const n = open ? (po!.offerList || []).length : 0;
  const sub = work ? tr('We told {x}. You’re free for other jobs.', { x: f || tr('your client') }) : tr('We told {x}. Nobody is coming, and you owe nothing.', { x: f || tr('the worker') });
  return (
    <Moment
      quiet
      icon="x"
      title={tr('Job cancelled')}
      sub={open ? `${sub} ${n === 1 ? tr('Your request is open again, with 1 other offer.') : n ? tr('Your request is open again, with {n} other offers.', { n }) : tr('Your request is open again.')}` : sub}
      foot={
        work ? (
          <Big testID="cancelled-home" title={tr('Back to work')} onPress={goHome} />
        ) : (
          <>
            <Big
              testID="cancelled-again"
              title={open ? (n ? tr('See the other offers') : tr('See my request')) : tr('Find someone else')}
              onPress={() => {
                goHome();
                setTimeout(() => (open ? openRequestOf(po!.id) : router.push(`/need?q=${encodeURIComponent(need || '')}` as any)), 60);
              }}
            />
            <Link testID="cancelled-home" title={tr('Back to home')} color="text" h={48} style={{ marginTop: 8 }} onPress={goHome} />
          </>
        )
      }
    />
  );
}
