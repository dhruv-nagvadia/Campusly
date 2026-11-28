import { useEffect, useState } from 'react';

export const useReplySheet = (visible: boolean, minLength: number) => {
  const [text, setText] = useState('');
  useEffect(() => {
    if (visible) setText('');
  }, [visible]);
  const length = text.trim().length;
  return { text, setText, length, valid: length >= minLength };
};
