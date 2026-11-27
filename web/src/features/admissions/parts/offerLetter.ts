import { OFFER_LETTER_TERMS, type OfferLanguage } from '@/domain/admissions';
import { formatDate, formatINR } from '@/lib/format';

export interface LetterFacts {
  school: string;
  child: string;
  classLabel: string;
  year: string;
  amount: number;
  /** yyyy-mm-dd */
  validUntil: string;
  link: string;
}

export interface LetterText {
  title: string;
  greeting: string;
  lines: string[];
  linkLabel: string;
  link: string;
  terms: string;
}

/** The text of the offer letter in the language the school picked. The Gujarati wording is a draft for the school to approve. */
export function offerLetter(language: OfferLanguage, f: LetterFacts): LetterText {
  const date = formatDate(f.validUntil);
  const free = f.amount <= 0;
  if (language === 'Gujarati') {
    return {
      title: 'પ્રવેશ ઓફર',
      greeting: 'માનનીય વાલીશ્રી,',
      lines: [
        `${f.school} માં વર્ષ ${f.year} માટે ${f.child} ને ${f.classLabel} માં પ્રવેશ આપતાં અમને આનંદ થાય છે.`,
        free ? 'આ પ્રવેશ માટે કોઈ ફી ભરવાની નથી.' : `પ્રવેશ ફી: ${formatINR(f.amount)}`,
        `માન્ય તારીખ: ${date}`,
      ],
      linkLabel: free ? 'વિગતો માટેની લિંક' : 'ચુકવણી લિંક',
      link: f.link,
      terms: 'આ તારીખ સુધી સીટ રાખવામાં આવશે. ત્યારબાદ સીટ આગળના બાળકને આપવામાં આવશે.',
    };
  }
  return {
    title: 'Admission offer',
    greeting: 'Dear parent,',
    lines: [
      `We are happy to offer ${f.child} a seat in ${f.classLabel} at ${f.school} for ${f.year}.`,
      free ? 'No admission fee is due for this seat.' : `Admission fee: ${formatINR(f.amount)}`,
      `Valid until ${date}`,
    ],
    linkLabel: free ? 'Details' : 'Pay online',
    link: f.link,
    terms: OFFER_LETTER_TERMS,
  };
}
