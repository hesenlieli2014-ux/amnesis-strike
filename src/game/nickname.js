// Nickname rules, used by both the server and the game.
// LONG words are blocked anywhere in a name; SHORT ones only as a whole word,
// so names like Hassan or Dickson stay allowed. Add your own to either list.
const LONG = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'penis', 'vagina', 'pussy', 'porn', 'hitler', 'nazi', 'rapist',
  'blyat', 'pizd', 'mudak', 'pidor', 'gandon', 'siktir', 'sikdir', 'orospu', 'amciq', 'qehbe', 'gehbe', 'yarrak', 'peyser', 'dalbayob',
  'бля', 'пизд', 'мудак', 'пидор', 'гандон', 'долбоеб'];
const SHORT = ['ass', 'sex', 'dick', 'cock', 'cum', 'fag', 'kkk', 'rape', 'sik', 'amk', 'got', 'suka', 'xuy', 'huy', 'сука', 'хуй'];
const RESERVED = /^(you|opponent|host|admin|moderator|system|bot( .*)?|guest ?\d*)$/i;
const LOOKALIKE = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', ə: 'e', ı: 'i', ö: 'o', ü: 'u', ş: 's', ç: 'c', ğ: 'g', ё: 'е' };

// "f+u+c+k+" also matches stretched spellings such as "fuuuck".
const pattern = (word) => [...word].map((c) => `${c}+`).join('');
const plain = (text) => text.toLowerCase().replace(/[013457əıöüşçğё]/g, (c) => LOOKALIKE[c]);

// Returns the tidied nickname, or null if it is not allowed.
export function cleanNick(value) {
  if (typeof value !== 'string') return null;
  const nick = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{N} _-]{3,16}$/u.test(nick) || RESERVED.test(nick)) return null;
  const low = plain(nick);
  const joined = low.replace(/[ _\-\d]/g, '');
  if (LONG.some((w) => new RegExp(pattern(w)).test(joined))) return null;
  // whole words, also split at CamelCase and digits
  const words = [...nick.split(/[ _\-]|(?<=\p{Ll})(?=\p{Lu})/u).map(plain), ...low.split(/[ _\-\d]+/), joined];
  if (words.some((word) => SHORT.some((w) => new RegExp(`^${pattern(w)}$`).test(word)))) return null;
  return nick;
}
