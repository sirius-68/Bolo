/* A job was cancelled: say so plainly, and offer the way forward. */
import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { P, fname } from '../src/logic/core';
import { tradeFor } from '../src/g/data';
import { Moment } from '../src/g/parts';
import { goHome } from '../src/g/touch';
import { Big, Link } from '../src/g/ui';
import { tr } from '../src/logic/lang';

export default function Cancelled() {
  const { who, need, work } = useLocalSearchParams<{ who?: string; need?: string; work?: string }>();
  const f = who ? fname(P(who)?.name || '') : '';
  const trade = need ? tradeFor(need) : null;
  return (
    <Moment
      quiet
      icon="x"
      title={tr('Job cancelled')}
      sub={work ? tr('We told {x}. You’re free for other jobs.', { x: f || tr('your client') }) : tr('We told {x}. Nobody is coming, and you owe nothing.', { x: f || tr('the worker') })}
      foot={
        work ? (
          <Big testID="cancelled-home" title={tr('Back to work')} onPress={goHome} />
        ) : (
          <>
            <Big
              testID="cancelled-again"
              title={tr('Find someone else')}
              onPress={() => {
                goHome();
                setTimeout(() => router.push((trade ? `/workers?trade=${encodeURIComponent(trade)}&need=${encodeURIComponent(need || '')}` : '/need') as any), 60);
              }}
            />
            <Link testID="cancelled-home" title={tr('Back to home')} color="text" h={48} style={{ marginTop: 8 }} onPress={goHome} />
          </>
        )
      }
    />
  );
}
