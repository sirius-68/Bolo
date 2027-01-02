import React from 'react';
import { Gone } from '../src/g/parts';
import { tr } from '../src/logic/lang';

/** A link to a page that does not exist. */
export default function NotFound() {
  return <Gone title={tr('This page isn’t here')} text={tr('It may have moved or been removed.')} />;
}
