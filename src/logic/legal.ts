/* The terms, the privacy policy and the web page to delete an account. Their text is in legal/, built into web pages by
   scripts/build-legal.mjs. Nothing links to them until legal/details.json says ready: they need the company's name and
   a lawyer's eye first. */
import { Linking } from 'react-native';
import DETAILS from '../../legal/details.json';
import { toast } from '../g/notice';
import { isFr, tr } from './lang';

export const legalReady: boolean = DETAILS.ready;

export function openLegal(page: 'terms' | 'privacy') {
  void Linking.openURL(`${DETAILS.site}${isFr() ? 'fr/' : ''}${page}.html`).catch(() => toast(tr('Check your connection and try again.')));
}
