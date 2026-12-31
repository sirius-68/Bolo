/* Countries with international dialling codes (ISO 3166-1 alpha-2, name, code). */
import { COUNTRIES_FR } from '../lang/countries';
import { isFr } from '../logic/lang';

export type Country = { iso: string; name: string; dial: string };

const RAW = `AF Afghanistan 93|AX Åland Islands 358|AL Albania 355|DZ Algeria 213|AS American Samoa 1684|AD Andorra 376|AO Angola 244|AI Anguilla 1264|AG Antigua and Barbuda 1268|AR Argentina 54|AM Armenia 374|AW Aruba 297|AU Australia 61|AT Austria 43|AZ Azerbaijan 994|BS Bahamas 1242|BH Bahrain 973|BD Bangladesh 880|BB Barbados 1246|BY Belarus 375|BE Belgium 32|BZ Belize 501|BJ Benin 229|BM Bermuda 1441|BT Bhutan 975|BO Bolivia 591|BA Bosnia and Herzegovina 387|BW Botswana 267|BR Brazil 55|VG British Virgin Islands 1284|BN Brunei 673|BG Bulgaria 359|BF Burkina Faso 226|BI Burundi 257|KH Cambodia 855|CM Cameroon 237|CA Canada 1|CV Cape Verde 238|KY Cayman Islands 1345|CF Central African Republic 236|TD Chad 235|CL Chile 56|CN China 86|CO Colombia 57|KM Comoros 269|CG Congo 242|CD Congo (DRC) 243|CK Cook Islands 682|CR Costa Rica 506|CI Côte d’Ivoire 225|HR Croatia 385|CU Cuba 53|CW Curaçao 599|CY Cyprus 357|CZ Czechia 420|DK Denmark 45|DJ Djibouti 253|DM Dominica 1767|DO Dominican Republic 1809|EC Ecuador 593|EG Egypt 20|SV El Salvador 503|GQ Equatorial Guinea 240|ER Eritrea 291|EE Estonia 372|SZ Eswatini 268|ET Ethiopia 251|FK Falkland Islands 500|FO Faroe Islands 298|FJ Fiji 679|FI Finland 358|FR France 33|GF French Guiana 594|PF French Polynesia 689|GA Gabon 241|GM Gambia 220|GE Georgia 995|DE Germany 49|GH Ghana 233|GI Gibraltar 350|GG Guernsey 44|GR Greece 30|GL Greenland 299|GD Grenada 1473|GP Guadeloupe 590|GU Guam 1671|GT Guatemala 502|GN Guinea 224|GW Guinea-Bissau 245|GY Guyana 592|HT Haiti 509|HN Honduras 504|HK Hong Kong 852|HU Hungary 36|IS Iceland 354|IN India 91|ID Indonesia 62|IR Iran 98|IQ Iraq 964|IE Ireland 353|IM Isle of Man 44|IL Israel 972|IT Italy 39|JM Jamaica 1876|JP Japan 81|JE Jersey 44|JO Jordan 962|KZ Kazakhstan 7|KE Kenya 254|KI Kiribati 686|XK Kosovo 383|KW Kuwait 965|KG Kyrgyzstan 996|LA Laos 856|LV Latvia 371|LB Lebanon 961|LS Lesotho 266|LR Liberia 231|LY Libya 218|LI Liechtenstein 423|LT Lithuania 370|LU Luxembourg 352|MO Macao 853|MG Madagascar 261|MW Malawi 265|MY Malaysia 60|MV Maldives 960|ML Mali 223|MT Malta 356|MH Marshall Islands 692|MQ Martinique 596|MR Mauritania 222|MU Mauritius 230|YT Mayotte 262|MX Mexico 52|FM Micronesia 691|MD Moldova 373|MC Monaco 377|MN Mongolia 976|ME Montenegro 382|MS Montserrat 1664|MA Morocco 212|MZ Mozambique 258|MM Myanmar 95|NA Namibia 264|NR Nauru 674|NP Nepal 977|NL Netherlands 31|NC New Caledonia 687|NZ New Zealand 64|NI Nicaragua 505|NE Niger 227|NG Nigeria 234|NU Niue 683|KP North Korea 850|MK North Macedonia 389|MP Northern Mariana Islands 1670|NO Norway 47|OM Oman 968|PK Pakistan 92|PW Palau 680|PS Palestine 970|PA Panama 507|PG Papua New Guinea 675|PY Paraguay 595|PE Peru 51|PH Philippines 63|PL Poland 48|PT Portugal 351|PR Puerto Rico 1787|QA Qatar 974|RE Réunion 262|RO Romania 40|RU Russia 7|RW Rwanda 250|KN Saint Kitts and Nevis 1869|LC Saint Lucia 1758|VC Saint Vincent and the Grenadines 1784|WS Samoa 685|SM San Marino 378|ST São Tomé and Príncipe 239|SA Saudi Arabia 966|SN Senegal 221|RS Serbia 381|SC Seychelles 248|SL Sierra Leone 232|SG Singapore 65|SX Sint Maarten 1721|SK Slovakia 421|SI Slovenia 386|SB Solomon Islands 677|SO Somalia 252|ZA South Africa 27|KR South Korea 82|SS South Sudan 211|ES Spain 34|LK Sri Lanka 94|SD Sudan 249|SR Suriname 597|SE Sweden 46|CH Switzerland 41|SY Syria 963|TW Taiwan 886|TJ Tajikistan 992|TZ Tanzania 255|TH Thailand 66|TL Timor-Leste 670|TG Togo 228|TO Tonga 676|TT Trinidad and Tobago 1868|TN Tunisia 216|TR Türkiye 90|TM Turkmenistan 993|TC Turks and Caicos Islands 1649|TV Tuvalu 688|UG Uganda 256|UA Ukraine 380|AE United Arab Emirates 971|GB United Kingdom 44|US United States 1|UY Uruguay 598|VI US Virgin Islands 1340|UZ Uzbekistan 998|VU Vanuatu 678|VA Vatican City 39|VE Venezuela 58|VN Vietnam 84|WF Wallis and Futuna 681|YE Yemen 967|ZM Zambia 260|ZW Zimbabwe 263`;

export const COUNTRIES: Country[] = RAW.split('|').map((r) => {
  const parts = r.trim().split(' ');
  return { iso: parts[0], dial: parts[parts.length - 1], name: parts.slice(1, -1).join(' ') };
});

/** Emoji flag from an ISO code. */
export const flag = (iso: string) => String.fromCodePoint(...iso.toUpperCase().split('').map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

/** A country's name in the app's language. */
export const countryName = (iso?: string | null) => (isFr() && COUNTRIES_FR[(iso || '').toUpperCase()]) || countryByIso(iso)?.name || '';
export const countryByIso = (iso?: string | null) => COUNTRIES.find((c) => c.iso === (iso || '').toUpperCase());

/* Which country a clock setting belongs to. A phone set to "English (United States)" in Douala is in Cameroon, so
   the clock is asked before the language setting. */
const ZONES: Record<string, string> = Object.fromEntries(
  (`Africa/Douala CM|Africa/Libreville GA|Africa/Brazzaville CG|Africa/Kinshasa CD|Africa/Ndjamena TD|Africa/Bangui CF|Africa/Malabo GQ|Africa/Dakar SN|Africa/Abidjan CI|Africa/Bamako ML|Africa/Ouagadougou BF|Africa/Niamey NE|Africa/Lome TG|Africa/Porto-Novo BJ|Africa/Accra GH|Africa/Casablanca MA|Africa/Tunis TN|Africa/Algiers DZ|` +
    `Europe/Paris FR|Europe/Brussels BE|Europe/Amsterdam NL|Europe/Luxembourg LU|Europe/Berlin DE|Europe/Vienna AT|Europe/Zurich CH|Europe/Vaduz LI|Europe/Madrid ES|Atlantic/Canary ES|Europe/Lisbon PT|Atlantic/Azores PT|Atlantic/Madeira PT|Europe/Andorra AD|Europe/Monaco MC|Europe/Rome IT|Europe/San_Marino SM|Europe/Vatican VA|Europe/Malta MT|` +
    `Europe/London GB|Europe/Belfast GB|Europe/Jersey JE|Europe/Guernsey GG|Europe/Isle_of_Man IM|Europe/Gibraltar GI|Europe/Dublin IE|Atlantic/Reykjavik IS|Atlantic/Faroe FO|Europe/Copenhagen DK|Europe/Stockholm SE|Europe/Oslo NO|Europe/Helsinki FI|Europe/Mariehamn AX|Europe/Tallinn EE|Europe/Riga LV|Europe/Vilnius LT|` +
    `Europe/Warsaw PL|Europe/Prague CZ|Europe/Bratislava SK|Europe/Budapest HU|Europe/Ljubljana SI|Europe/Zagreb HR|Europe/Belgrade RS|Europe/Sarajevo BA|Europe/Podgorica ME|Europe/Skopje MK|Europe/Tirane AL|Europe/Athens GR|Asia/Nicosia CY|Europe/Sofia BG|Europe/Bucharest RO|Europe/Chisinau MD|Europe/Istanbul TR|Europe/Kiev UA|Europe/Kyiv UA|Europe/Minsk BY|Europe/Moscow RU|Europe/Kaliningrad RU|Europe/Samara RU|Asia/Yekaterinburg RU|Asia/Tbilisi GE|Asia/Yerevan AM|Asia/Baku AZ|` +
    `America/New_York US|America/Detroit US|America/Chicago US|America/Denver US|America/Boise US|America/Phoenix US|America/Los_Angeles US|America/Anchorage US|Pacific/Honolulu US|America/Puerto_Rico PR|America/Toronto CA|America/Montreal CA|America/Halifax CA|America/Winnipeg CA|America/Edmonton CA|America/Vancouver CA|Indian/Reunion RE|America/Martinique MQ|America/Guadeloupe GP|America/Cayenne GF`)
    .split('|')
    .map((x) => x.split(' ')),
);
/** The country this phone is in: by its clock, else its language setting (falls back to Cameroon). */
export function deviceCountry(): Country {
  try {
    const c = countryByIso(ZONES[Intl.DateTimeFormat().resolvedOptions().timeZone || '']);
    if (c) return c;
  } catch {}
  try {
    const L = require('expo-localization');
    const r = L.getLocales?.()[0]?.regionCode || L.region;
    const c = countryByIso(r);
    if (c) return c;
  } catch {}
  return countryByIso('CM')!;
}


